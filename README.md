<div align="center">

# Location Service

### Vietnam administrative location master data for seller pickup, customer addresses, and shipping integrations.

NestJS 11 · TypeScript · PostgreSQL · TypeORM · Swagger · Helmet

</div>

---

## The Problem

Address data changes over time, especially after administrative boundary updates. If every feature keeps its own province and ward list, seller onboarding, checkout, shipping fee calculation, and carrier mapping will eventually disagree.

Location Service gives the platform one internal source of truth for provinces, wards, and future carrier location mappings.

---

## See It Work

```bash
cd services/location-service
cp .env.example .env
npm run dev

# List provinces
curl "http://localhost:3006/api/v1/locations?type=province&pageSize=20"

# List wards under a province
curl "http://localhost:3006/api/v1/locations?type=ward&parentId={provinceId}&pageSize=100"

# Read one location
curl "http://localhost:3006/api/v1/locations/{locationId}"
```

Swagger is available in development at:

```text
http://localhost:3006/docs
```

---

## Quick Start

```bash
cd services/location-service
cp .env.example .env
npm install
npm run dev
```

Required local infrastructure:

```text
PostgreSQL database: bin_ecommerce_location
Default port:        3006
API prefix:          /api/v1
```

Seed Vietnam administrative data:

```bash
cd services/location-service
npm run import:provinces
```

The import reads from `LOCATION_IMPORT_SOURCE_URL`, defaults to:

```text
https://provinces.open-api.vn/api/v2/?depth=2
```

---

## Trust And Operations

| Concern | How this service handles it |
| --- | --- |
| Network calls | Runtime API reads PostgreSQL only. The import script calls the configured public source URL explicitly. |
| Database writes | Runtime endpoints are read-only. The import script upserts province and ward rows idempotently. |
| External dependency | The public source is used only for seeding local/internal data, not for user request latency. |
| User data | Stores administrative locations only. No customer address line, phone, or identity document is stored here. |
| Reversibility | Re-run import safely or reset the `bin_ecommerce_location` database locally. |

---

## API Reference

All routes are served under `/api/v1`.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/locations` | List locations with type, parent, search, and pagination filters. |
| `GET` | `/locations/:id` | Read one active location by UUID. |
| `GET` | `/locations/:id/children` | List direct children of a location. |

### `GET /locations`

Query parameters:

| Name | Type | Notes |
| --- | --- | --- |
| `type` | `province` \| `district` \| `ward` | Filter by administrative level. |
| `parentId` | UUID | Return direct children under a parent. |
| `parentCode` | string | Resolve parent by external source code, then list children. |
| `search` | string | Case-insensitive search by name or codename. |
| `adminVersion` | string | Defaults to `v2`. |
| `includeInactive` | boolean | Defaults to `false`. |
| `page` | number | Defaults to `1`. |
| `pageSize` | number | Defaults to `100`, max `500`. |

Example response shape:

```json
{
  "items": [
    {
      "id": "336cb5de-b1f1-4a14-8bf5-7e0cbccf41d9",
      "parentId": null,
      "code": "79",
      "name": "Thành phố Hồ Chí Minh",
      "type": "province",
      "level": 0,
      "adminVersion": "v2",
      "isActive": true
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 100,
  "totalPages": 1
}
```

---

## Import Design

<details>
<summary><b>Why import into our own database?</b></summary>

The frontend and seller-service should not depend on an external public API for every address picker or submit validation. Importing once gives the platform:

- Stable UUIDs for service-to-service references.
- Internal versioning through `admin_version`.
- Ability to map carrier-specific location IDs later.
- Predictable request latency and availability.
- Idempotent re-imports through unique source keys.

</details>

<details>
<summary><b>Current data version</b></summary>

The default import uses `provinces-open-api` v2 with `depth=2`, which provides the post-2025 province and ward model.

The entity still supports `district` as a type so later shipping integrations can map older carrier datasets or carrier APIs that still include district-level concepts.

</details>

---

## Data Model

`locations` stores the administrative tree.

| Field | Purpose |
| --- | --- |
| `id` | Internal UUID referenced by seller/order/shipping services. |
| `parent_id` | Self-reference for province -> ward or province -> district -> ward trees. |
| `code`, `codename` | Source identity and searchable normalized name. |
| `name`, `division_type` | Official display data. |
| `type`, `level`, `path` | Tree rendering and validation. |
| `admin_version` | Supports multiple administrative boundary versions. |
| `source_platform` | Distinguishes public source data from future carrier data. |
| `metadata` | Source-specific details that do not deserve first-class columns yet. |

---

## Integration Flow

```text
Seller Register UI
  -> API Gateway
  -> Location Service: GET /api/v1/locations?type=province
  -> Location Service: GET /api/v1/locations?type=ward&parentId={provinceId}
  -> Seller Service validates province/ward pair before submit
```

Future shipping flow:

```text
Checkout address
  -> Location Service returns internal IDs
  -> Shipping Service maps internal IDs to carrier IDs
  -> Carrier quote / fulfillment API
```

---

## Engineering Notes

- Nest global prefix and URI versioning are enabled: `/api/v1`.
- `ValidationPipe` uses `whitelist`, `forbidNonWhitelisted`, and implicit conversion.
- Helmet is configured through `common/config/helmet.config.ts`.
- CORS is disabled at the service level because browser traffic should enter through API Gateway.
- Import script creates its own TypeORM `DataSource` so it can run without the HTTP server.

---

## Scripts

```bash
npm run dev              # Start with Nest watch mode
npm run build            # Compile service
npm run start            # Run compiled service
npm run import:provinces # Import Vietnam province/ward master data
npm run type-check       # TypeScript noEmit check
npm run lint             # ESLint over src
npm run test             # Jest
```

---

## Environment

See [.env.example](./.env.example).

Production should inject these variables per service through Secret Manager, Kubernetes Secret, ECS Task Definition, or CI/CD secrets. Do not reuse the root local Docker `.env` as a production secret source.

