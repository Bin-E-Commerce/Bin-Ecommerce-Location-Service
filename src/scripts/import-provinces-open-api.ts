import "reflect-metadata";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DataSource, Repository } from "typeorm";
import type { QueryDeepPartialEntity } from "typeorm/query-builder/QueryPartialEntity";
import { Location } from "../database/entities/location.entity";

interface OpenApiWard {
  name: string;
  code: number | string;
  codename?: string;
  division_type?: string;
  short_codename?: string;
}

interface OpenApiProvince {
  name: string;
  code: number | string;
  codename?: string;
  division_type?: string;
  phone_code?: number | string;
  wards?: OpenApiWard[];
}

type LocationUpsertRow = Pick<
  Location,
  | "parentId"
  | "code"
  | "codename"
  | "name"
  | "type"
  | "divisionType"
  | "level"
  | "path"
  | "phoneCode"
  | "isActive"
  | "sourcePlatform"
  | "adminVersion"
  | "metadata"
>;

const SOURCE_PLATFORM = "provinces-open-api";
const ADMIN_VERSION = "v2";

// Nạp file .env local để script import chạy độc lập ngoài Nest runtime.
function loadLocalEnv(): void {
  const envPath = resolve(process.cwd(), ".env");
  if (!existsSync(envPath)) return;

  const lines = readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();
    if (!process.env[key]) process.env[key] = value;
  }
}

// Tạo DataSource riêng cho script để import được cả khi HTTP server chưa chạy.
function createDataSource(): DataSource {
  return new DataSource({
    type: "postgres",
    host: process.env.POSTGRES_HOST ?? "localhost",
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    username: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB,
    entities: [Location],
    synchronize: process.env.NODE_ENV !== "production",
    logging: process.env.TYPEORM_LOGGING === "true",
  });
}

// Fetch dữ liệu hành chính v2 từ nguồn public, chỉ dùng để seed vào DB nội bộ.
async function fetchProvinces(): Promise<OpenApiProvince[]> {
  const sourceUrl =
    process.env.LOCATION_IMPORT_SOURCE_URL ??
    "https://provinces.open-api.vn/api/v2/?depth=2";
  const response = await fetch(sourceUrl);

  if (!response.ok) {
    throw new Error(`Failed to fetch provinces: ${response.status}`);
  }

  const data = (await response.json()) as unknown;
  if (!Array.isArray(data)) {
    throw new Error("Province source response is not an array");
  }

  return data as OpenApiProvince[];
}

// Chia nhỏ batch để upsert ổn định nếu nguồn dữ liệu tăng kích thước trong tương lai.
function chunkRows<T>(rows: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += size) {
    chunks.push(rows.slice(index, index + size));
  }

  return chunks;
}

// Upsert theo khóa nguồn để chạy lại script không tạo bản ghi trùng.
async function upsertLocations(
  repository: Repository<Location>,
  rows: LocationUpsertRow[],
): Promise<void> {
  for (const chunk of chunkRows(rows, 500)) {
    await repository.upsert(chunk as QueryDeepPartialEntity<Location>[], [
      "sourcePlatform",
      "adminVersion",
      "type",
      "code",
    ]);
  }
}

// Import province trước để lấy UUID nội bộ, sau đó import ward với parentId đúng.
async function importLocations(): Promise<void> {
  loadLocalEnv();

  const dataSource = createDataSource();
  await dataSource.initialize();

  try {
    const repository = dataSource.getRepository(Location);
    const provinces = await fetchProvinces();
    const provinceRows: LocationUpsertRow[] = provinces.map((province) => ({
      parentId: null,
      code: String(province.code),
      codename: province.codename ?? null,
      name: province.name,
      type: "province",
      divisionType: province.division_type ?? null,
      level: 0,
      path: province.name,
      phoneCode:
        province.phone_code === undefined ? null : String(province.phone_code),
      isActive: true,
      sourcePlatform: SOURCE_PLATFORM,
      adminVersion: ADMIN_VERSION,
      metadata: {
        sourceWardCount: province.wards?.length ?? 0,
      },
    }));

    await upsertLocations(repository, provinceRows);

    const savedProvinces = await repository.find({
      where: {
        sourcePlatform: SOURCE_PLATFORM,
        adminVersion: ADMIN_VERSION,
        type: "province",
      },
    });
    const provinceByCode = new Map(
      savedProvinces.map((province) => [province.code, province]),
    );
    const wardRows = provinces.flatMap((province) => {
      const parent = provinceByCode.get(String(province.code));
      if (!parent) return [];

      return (province.wards ?? []).map<LocationUpsertRow>((ward) => ({
        parentId: parent.id,
        code: String(ward.code),
        codename: ward.codename ?? null,
        name: ward.name,
        type: "ward",
        divisionType: ward.division_type ?? null,
        level: 1,
        path: `${parent.name} > ${ward.name}`,
        phoneCode: parent.phoneCode,
        isActive: true,
        sourcePlatform: SOURCE_PLATFORM,
        adminVersion: ADMIN_VERSION,
        metadata: {
          shortCodename: ward.short_codename ?? null,
          sourceParentCode: String(province.code),
        },
      }));
    });

    await upsertLocations(repository, wardRows);

    console.log(
      `[location-import] Imported ${provinceRows.length} provinces and ${wardRows.length} wards`,
    );
  } finally {
    await dataSource.destroy();
  }
}

void importLocations().catch((error: unknown) => {
  console.error("[location-import] Failed", error);
  process.exitCode = 1;
});
