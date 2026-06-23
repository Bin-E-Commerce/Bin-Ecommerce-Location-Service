import { Type } from "class-transformer";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from "class-validator";
import type { LocationType } from "../../../database/entities/location.entity";

const LOCATION_TYPES: LocationType[] = ["province", "district", "ward"];

export class ListLocationsQueryDto {
  @IsOptional()
  @IsIn(LOCATION_TYPES)
  type?: LocationType;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsString()
  parentCode?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  adminVersion = "v2";

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  includeInactive = false;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  pageSize = 100;
}
