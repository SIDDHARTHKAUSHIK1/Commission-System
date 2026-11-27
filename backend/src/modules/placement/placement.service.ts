import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { PlacementSide } from '../../common/constants/commission.constants';
import { TeamVolumeSummary } from './interfaces/placement.interface';

@Injectable()
export class PlacementService {
  constructor(private prisma: PrismaService) {}

  async getPlacementNode(userId: string) {
    const node = await this.prisma.placementNode.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            referralCode: true,
          },
        },
      },
    });

    if (!node) {
      throw new NotFoundException('Placement node not found');
    }

    return node;
  }

  private async findAvailablePosition(
    tx: Prisma.TransactionClient,
    parentNodeId: string,
  ) {
    const queue = [parentNodeId];

    while (queue.length > 0) {
      const currentId = queue.shift()!;

      const children = await tx.placementNode.findMany({
        where: { parentId: currentId },
        select: { id: true, side: true },
        orderBy: { side: 'asc' },
      });

      const leftOccupied = children.some((child) => child.side === 'LEFT');
      const rightOccupied = children.some((child) => child.side === 'RIGHT');

      if (!leftOccupied) {
        return {
          parentId: currentId,
          side: PlacementSide.LEFT,
        };
      }

      if (!rightOccupied) {
        return {
          parentId: currentId,
          side: PlacementSide.RIGHT,
        };
      }

      for (const child of children) {
        queue.push(child.id);
      }
    }

    throw new BadRequestException(
      'Unable to find an available placement position',
    );
  }

  private async assertNoCycle(
    tx: Prisma.TransactionClient,
    userNodeId: string,
    targetParentNodeId: string,
  ) {
    const queue = [userNodeId];
    while (queue.length > 0) {
      const currentId = queue.shift()!;
      if (currentId === targetParentNodeId) {
        throw new BadRequestException('Circular placement is not allowed');
      }

      const children = await tx.placementNode.findMany({
        where: { parentId: currentId },
        select: { id: true },
      });

      queue.push(...children.map((child) => child.id));
    }
  }

  async autoPlaceUser(userId: string, parentUserId: string) {
    if (userId === parentUserId) {
      throw new BadRequestException('User cannot be placed under themselves');
    }

    const maxRetries = 3;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            const userNode = await tx.placementNode.findUnique({
              where: { userId },
            });

            if (!userNode) {
              throw new NotFoundException('User placement node not found');
            }

            if (userNode.parentId) {
              throw new ConflictException('User is already placed');
            }

            const parentNode = await tx.placementNode.findUnique({
              where: { userId: parentUserId },
            });

            if (!parentNode) {
              throw new NotFoundException('Placement parent not found');
            }

            await this.assertNoCycle(tx, userNode.id, parentNode.id);

            const position = await this.findAvailablePosition(
              tx,
              parentNode.id,
            );

            await this.assertNoCycle(tx, userNode.id, position.parentId);

            return await tx.placementNode.update({
              where: { userId },
              data: {
                parentId: position.parentId,
                side: position.side,
              },
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                  },
                },
              },
            });
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          },
        );
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2002', 'P2034'].includes(error.code)
        ) {
          if (attempt === maxRetries - 1) {
            throw new ConflictException(
              'Placement position was occupied. Please retry.',
            );
          }
          continue;
        }
        throw error;
      }
    }
  }

  async manualPlaceUser(
    userId: string,
    parentUserId: string,
    side: PlacementSide,
  ) {
    if (userId === parentUserId) {
      throw new BadRequestException('Self placement is not allowed');
    }

    return this.prisma.$transaction(
      async (tx) => {
        const userNode = await tx.placementNode.findUnique({
          where: { userId },
        });

        const parentNode = await tx.placementNode.findUnique({
          where: { userId: parentUserId },
        });

        if (!userNode || !parentNode) {
          throw new NotFoundException(
            'User or parent placement node not found',
          );
        }

        if (userNode.parentId) {
          throw new ConflictException('User is already placed');
        }

        await this.assertNoCycle(tx, userNode.id, parentNode.id);

        const existingPosition = await tx.placementNode.findFirst({
          where: {
            parentId: parentNode.id,
            side,
          },
        });

        if (existingPosition) {
          throw new ConflictException(`${side} position is already occupied`);
        }

        return tx.placementNode.update({
          where: { userId },
          data: {
            parentId: parentNode.id,
            side,
          },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

  async getDirectPositions(userId: string) {
    const node = await this.getPlacementNode(userId);

    const children = await this.prisma.placementNode.findMany({
      where: { parentId: node.id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            referralCode: true,
            isActive: true,
          },
        },
      },
    });

    return {
      left: children.find((child) => child.side === 'LEFT') ?? null,
      right: children.find((child) => child.side === 'RIGHT') ?? null,
    };
  }

  private async collectSubtreeUserIds(rootNodeId: string): Promise<string[]> {
    const userIds: string[] = [];
    const queue = [rootNodeId];

    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const node = await this.prisma.placementNode.findUnique({
        where: { id: currentId },
        select: {
          userId: true,
          children: { select: { id: true } },
        },
      });
      if (!node) continue;
      userIds.push(node.userId);
      for (const child of node.children) {
        queue.push(child.id);
      }
    }

    return userIds;
  }

  async getTeamVolume(userId: string): Promise<TeamVolumeSummary> {
    const node = await this.getPlacementNode(userId);
    const directChildren = await this.prisma.placementNode.findMany({
      where: { parentId: node.id },
    });

    const leftRoot = directChildren.find((c) => c.side === 'LEFT');
    const rightRoot = directChildren.find((c) => c.side === 'RIGHT');

    const leftUserIds = leftRoot
      ? await this.collectSubtreeUserIds(leftRoot.id)
      : [];
    const rightUserIds = rightRoot
      ? await this.collectSubtreeUserIds(rightRoot.id)
      : [];

    const [leftAgg, rightAgg, ratioRule] = await Promise.all([
      leftUserIds.length > 0
        ? this.prisma.businessVolumeLedger.aggregate({
            where: { userId: { in: leftUserIds } },
            _sum: { amount: true },
          })
        : Promise.resolve({ _sum: { amount: 0 } }),
      rightUserIds.length > 0
        ? this.prisma.businessVolumeLedger.aggregate({
            where: { userId: { in: rightUserIds } },
            _sum: { amount: true },
          })
        : Promise.resolve({ _sum: { amount: 0 } }),
      this.prisma.commissionRule.findUnique({
        where: { key: 'BALANCE_RATIO' },
      }),
    ]);

    const leftVolume = leftAgg._sum.amount || 0;
    const rightVolume = rightAgg._sum.amount || 0;
    const totalVolume = leftVolume + rightVolume;
    const smallerSide = Math.min(leftVolume, rightVolume);
    const largerSide = Math.max(leftVolume, rightVolume);
    const balanceRatio =
      largerSide > 0 ? Number((smallerSide / largerSide).toFixed(4)) : 0;
    const requiredRatio = ratioRule ? ratioRule.percentage : 0.6;
    const isBalanced = largerSide > 0 && balanceRatio >= requiredRatio;

    return {
      userId,
      leftVolume,
      rightVolume,
      totalVolume,
      smallerSide,
      largerSide,
      balanceRatio,
      requiredRatio,
      isBalanced,
      leftMemberCount: leftUserIds.length,
      rightMemberCount: rightUserIds.length,
    };
  }

  async getPlacementTree(userId: string, maxDepth = 4) {
    const rootNode = await this.getPlacementNode(userId);

    const buildNode = async (
      nodeId: string,
      depth: number,
    ): Promise<any> => {
      const node = await this.prisma.placementNode.findUnique({
        where: { id: nodeId },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              referralCode: true,
              isActive: true,
              businessVolumeEntries: {
                select: { amount: true },
              },
            },
          },
          children: {
            orderBy: { side: 'asc' },
          },
        },
      });
      if (!node) return null;

      const ownVolume = node.user.businessVolumeEntries.reduce(
        (sum, bv) => sum + bv.amount,
        0,
      );

      let left: any = null;
      let right: any = null;

      if (depth < maxDepth) {
        const leftChild = node.children.find((c) => c.side === 'LEFT');
        const rightChild = node.children.find((c) => c.side === 'RIGHT');
        if (leftChild) left = await buildNode(leftChild.id, depth + 1);
        if (rightChild) right = await buildNode(rightChild.id, depth + 1);
      }

      return {
        nodeId: node.id,
        userId: node.user.id,
        name: node.user.name,
        email: node.user.email,
        referralCode: node.user.referralCode,
        isActive: node.user.isActive,
        side: node.side,
        ownVolume,
        left,
        right,
      };
    };

    return buildNode(rootNode.id, 0);
  }

  async getUnplacedUsers() {
    const rootAdmin = await this.prisma.user.findFirst({
      where: { role: 'ADMIN' },
      orderBy: { createdAt: 'asc' },
    });

    return this.prisma.placementNode.findMany({
      where: {
        parentId: null,
        userId: rootAdmin ? { not: rootAdmin.id } : undefined,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            referralCode: true,
          },
        },
      },
    });
  }
}
