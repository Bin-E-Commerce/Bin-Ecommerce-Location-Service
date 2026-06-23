import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Location } from "../../../database/entities/location.entity";
import { ListLocationsQueryDto } from "../dto/list-locations-query.dto";
import { PaginatedResponse } from "../types/paginated-response.type";

@Injectable()
export class LocationsService {
  constructor(
    @InjectRepository(Location)
    private readonly locationRepository: Repository<Location>,
  ) {}

  // Lấy danh sách địa điểm theo cấp cha/type/search để FE render combobox tỉnh/xã theo từng bước.
  async listLocations(
    query: ListLocationsQueryDto,
  ): Promise<PaginatedResponse<Location>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 100;
    const adminVersion = query.adminVersion ?? "v2";
    const qb = this.locationRepository
      .createQueryBuilder("location")
      .where("location.adminVersion = :adminVersion", { adminVersion });

    if (!query.includeInactive) {
      qb.andWhere("location.isActive = :isActive", { isActive: true });
    }

    if (query.type) {
      qb.andWhere("location.type = :type", { type: query.type });
    }

    if (query.parentId) {
      qb.andWhere("location.parentId = :parentId", {
        parentId: query.parentId,
      });
    } else if (query.parentCode) {
      const parent = await this.locationRepository.findOne({
        where: {
          code: query.parentCode,
          adminVersion,
          isActive: true,
        },
      });

      if (!parent) {
        throw new NotFoundException("Parent location not found");
      }

      qb.andWhere("location.parentId = :parentId", { parentId: parent.id });
    } else if (!query.search && !query.type) {
      qb.andWhere("location.parentId IS NULL");
    }

    if (query.search?.trim()) {
      const keyword = `%${query.search.trim().toLowerCase()}%`;
      qb.andWhere(
        "(LOWER(location.name) LIKE :keyword OR LOWER(location.codename) LIKE :keyword)",
        { keyword },
      );
    }

    const [items, total] = await qb
      .orderBy("location.level", "ASC")
      .addOrderBy("location.name", "ASC")
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  // Lấy chi tiết một địa điểm để kiểm tra lựa chọn của FE còn hợp lệ trước khi lưu hồ sơ seller/order.
  async getLocationById(id: string): Promise<Location> {
    const location = await this.locationRepository.findOne({
      where: { id, isActive: true },
    });

    if (!location) {
      throw new NotFoundException("Location not found");
    }

    return location;
  }

  // Lấy danh sách con trực tiếp của một địa điểm, dùng cho cascade province -> ward.
  async listChildren(id: string): Promise<Location[]> {
    await this.getLocationById(id);

    return this.locationRepository.find({
      where: { parentId: id, isActive: true },
      order: { name: "ASC" },
    });
  }
}
