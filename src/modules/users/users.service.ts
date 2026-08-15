import { Injectable, NotFoundException } from '@nestjs/common';
import { UsersRepository } from './users.repository';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { PaginationDto, getPaginationParams, buildPaginationMeta } from '../../common/dto/pagination.dto';

@Injectable()
export class UsersService {
  constructor(private usersRepo: UsersRepository) {}

  async getProfile(userId: string) {
    const user = await this.usersRepo.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateProfile(userId: string, dto: UpdateUserDto) {
    const user = await this.usersRepo.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    return this.usersRepo.update(userId, dto);
  }

  async getAllUsers(pagination: PaginationDto, search?: string) {
    const { skip, take } = getPaginationParams(pagination);
    const { users, total } = await this.usersRepo.findAll({ skip, take, search });
    return {
      items: users,
      meta: buildPaginationMeta(total, pagination.page || 1, pagination.limit || 20),
    };
  }

  async getUserById(id: string) {
    const user = await this.usersRepo.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateUserStatus(id: string, dto: UpdateUserStatusDto) {
    const user = await this.usersRepo.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return this.usersRepo.updateStatus(id, dto.status);
  }
}
