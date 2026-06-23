import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

export type LocationType = "province" | "district" | "ward";

@Entity("locations")
@Index(["sourcePlatform", "adminVersion", "type", "code"], { unique: true })
@Index(["parentId", "type", "isActive"])
@Index(["type", "isActive"])
export class Location {
  // ID nội bộ của đơn vị hành chính, dùng UUID để các service khác tham chiếu ổn định.
  @PrimaryGeneratedColumn("uuid")
  id: string;

  // ID đơn vị cha; null nghĩa là cấp tỉnh/thành phố.
  @Column({ name: "parent_id", type: "uuid", nullable: true })
  parentId: string | null;

  // Quan hệ cha giúp truy vấn cây địa chỉ như tỉnh -> xã/phường hoặc tỉnh -> quận/huyện -> xã/phường.
  @ManyToOne(() => Location, (location) => location.children, {
    nullable: true,
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "parent_id" })
  parent: Location | null;

  // Danh sách đơn vị con trực tiếp của địa điểm hiện tại.
  @OneToMany(() => Location, (location) => location.parent)
  children: Location[];

  // Mã đơn vị hành chính từ nguồn dữ liệu, dùng để import lại không bị trùng.
  @Column({ type: "varchar", length: 32 })
  code: string;

  // Mã định danh dạng không dấu của nguồn dữ liệu, tiện cho tìm kiếm hoặc debug.
  @Column({ type: "varchar", length: 255, nullable: true })
  codename: string | null;

  // Tên hiển thị chính thức, ví dụ "Thành phố Hồ Chí Minh" hoặc "Phường Bến Nghé".
  @Column({ type: "varchar", length: 255 })
  name: string;

  // Loại đơn vị hành chính; giữ cả district để sau này map dữ liệu carrier nếu cần.
  @Column({ type: "varchar", length: 30 })
  type: LocationType;

  // Mô tả loại đơn vị từ nguồn, ví dụ "thành phố trung ương", "phường", "xã".
  @Column({ name: "division_type", type: "varchar", length: 100, nullable: true })
  divisionType: string | null;

  // Cấp trong cây địa chỉ; province = 0, district = 1, ward = 1 hoặc 2 tùy phiên bản dữ liệu.
  @Column({ type: "int" })
  level: number;

  // Đường dẫn đầy đủ để hiển thị hoặc tìm kiếm, ví dụ "Thành phố Hồ Chí Minh > Phường Bến Nghé".
  @Column({ type: "text", nullable: true })
  path: string | null;

  // Mã điện thoại của tỉnh/thành nếu nguồn có cung cấp.
  @Column({ name: "phone_code", type: "varchar", length: 20, nullable: true })
  phoneCode: string | null;

  // Trạng thái bật/tắt để có thể ẩn địa điểm không còn dùng mà không xóa dữ liệu lịch sử.
  @Column({ name: "is_active", type: "boolean", default: true })
  isActive: boolean;

  // Nguồn dữ liệu, mặc định là provinces-open-api để phân biệt với dữ liệu carrier như ghn/ghtk.
  @Column({ name: "source_platform", type: "varchar", length: 60 })
  sourcePlatform: string;

  // Phiên bản hành chính; v2 là dữ liệu sau sáp nhập 07/2025.
  @Column({ name: "admin_version", type: "varchar", length: 20 })
  adminVersion: string;

  // Dữ liệu phụ từ nguồn import, dùng cho mapping carrier hoặc audit khi cần.
  @Column({ type: "jsonb", default: () => "'{}'::jsonb" })
  metadata: Record<string, unknown>;

  // Thời điểm tạo bản ghi trong database local.
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  // Thời điểm cập nhật gần nhất khi import lại hoặc admin chỉnh sửa.
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
