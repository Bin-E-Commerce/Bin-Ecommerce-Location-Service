import { Controller, Get, Param, Query } from "@nestjs/common";
import { ListLocationsQueryDto } from "../dto/list-locations-query.dto";
import { LocationsService } from "../services/locations.service";

@Controller("locations")
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  // Endpoint public cho FE lấy tỉnh/xã từ database nội bộ thay vì gọi API nguồn bên ngoài.
  @Get()
  listLocations(@Query() query: ListLocationsQueryDto) {
    return this.locationsService.listLocations(query);
  }

  // Endpoint public lấy chi tiết một địa điểm đã chọn.
  @Get(":id")
  getLocation(@Param("id") id: string) {
    return this.locationsService.getLocationById(id);
  }

  // Endpoint public lấy các đơn vị con để render cascade address picker.
  @Get(":id/children")
  listChildren(@Param("id") id: string) {
    return this.locationsService.listChildren(id);
  }
}
