# Implementation Plan - Full-Stack Logistics Transportation Management System

This document outlines the technical design, architecture, and step-by-step implementation plan for building a full-stack Logistics Transportation Management System (LogiTrack TMS).

The application is structured into three primary sub-projects:
1. **Backend**: Node.js + Express + MongoDB + Socket.io (already partially scaffolded with models, config, and `auth.controller.js`).
2. **Web Dashboard**: Next.js (React) + Leaflet.js + OpenStreetMap (completely free mapping with real-time fleet map, broker dashboard, dealer shipper panel, dispatcher panel, and admin panel).
3. **Mobile App**: Expo React Native (CDL uploads, GPS tracking, and in-app chat). To facilitate rapid desktop review, the web dashboard will also feature an interactive **mobile driver simulator** so you can view and test the mobile driver experience inside the web browser!

---

## User Review Required

> [!IMPORTANT]
> **Stripe Payments**: We are integrating Stripe ACH bank transfers. In local development, we will run in `test` mode, mocking Stripe responses when API keys are not provided.
> **Two-Factor Authentication**: 2FA is mandatory for Admin and Broker roles. During login, a standard QR code and verification flow using standard TOTP algorithms (e.g. Google Authenticator) will be supported.
> **Real-Time GPS Tracking & Geofences**: GPS updates occur every 30s during active loads, down to 60s when parked/slow (< 5 mph). Geofencing (500m radius) is calculated on-server using pure math (Haversine formula), triggering instant Socket.io-based dashboard toasts.

---

## Open Questions

> [!NOTE]
> 1. Do you have a preferred Stripe developer account key, or should we use placeholder credentials for testing? *(We will use mock stripe operations if no key is provided)*.
> 2. Are there any particular layout colors or typography styles you prefer? We plan to implement a high-end dark glassmorphism theme using Inter and Outfit fonts.

---

## Proposed Changes

We will build out all files in logical dependencies, starting with the backend routes and controllers, moving to the Next.js web application setup, and finally the Expo React Native app structure.

### 1. Backend Layer (Express API & Real-Time Tracking)

We need to implement the backend controllers, routes, and services that are missing, and plug them into the existing `server.js`.

```mermaid
graph TD
    User([User Client / Socket]) --> Router(Express Router / Socket Server)
    Router --> AuthM[Auth & RBAC Middleware]
    AuthM --> Controller[Feature Controllers]
    Controller --> DB[(MongoDB Mongoose)]
    Controller --> Sockets[Socket.io Server]
    Sockets --> |broadcast: location & alerts| Clients([Web Dashboards / Mobile])
    Geofence[Haversine Geofence Engine] --> |triggered by driver GPS| Sockets
```

#### [NEW] [location.service.js](file:///e:/logistic/backend/src/services/location.service.js)
- Implements the core GPS tracking logic:
  - `saveLocation(data)`: Updates the `CurrentLocation` collection (latest state) and inserts a record into `LocationHistory` (history track).
  - `checkGeofence(io, data)`: Uses the Haversine formula to compute distance from current coordinates to the active load's pickup and delivery locations.
  - Triggers Socket.io events (`alert:geofence` with type `AT_PICKUP` or `AT_DELIVERY`) and stores these as system-wide notifications in the DB.
  - Implements stopped/breakdown detection (raises a `LONG_STOP` alert to dispatchers if speed is 0 for over 30 minutes).

#### [NEW] [pdf.service.js](file:///e:/logistic/backend/src/services/pdf.service.js)
- Uses `pdfkit` to auto-generate:
  - Rate Confirmations.
  - Bills of Lading (BOL).
  - Invoices (on load delivery).
- Saves these files to `uploads/documents/` and generates public local URLs.

#### [NEW] Controllers:
- [NEW] [load.controller.js](file:///e:/logistic/backend/src/controllers/load.controller.js): Manages loads (create, update, delete, view, favorite, history).
- [NEW] [bid.controller.js](file:///e:/logistic/backend/src/controllers/bid.controller.js): Manages carrier bids (place bid, accept/reject, quickbook).
- [NEW] [dispatch.controller.js](file:///e:/logistic/backend/src/controllers/dispatch.controller.js): Driver status updates, proximity matching, exception handling, and HOS logs.
- [NEW] [document.controller.js](file:///e:/logistic/backend/src/controllers/document.controller.js): Document management, approval flow, and CDL/medical card expiry warnings.
- [NEW] [payment.controller.js](file:///e:/logistic/backend/src/controllers/payment.controller.js): Stripe invoices, quick pay option, and ACH transaction reporting.
- [NEW] [notification.controller.js](file:///e:/logistic/backend/src/controllers/notification.controller.js): Retrieval of user notifications, and sending out SMS/Email alerts.
- [NEW] [chat.controller.js](file:///e:/logistic/backend/src/controllers/chat.controller.js): Load chat rooms and history.
- [NEW] [admin.controller.js](file:///e:/logistic/backend/src/controllers/admin.controller.js): System configuration, user approval/suspension, and financial audit logging.
- [NEW] [report.controller.js](file:///e:/logistic/backend/src/controllers/report.controller.js): Dispatching reports and load KPIs.

#### [NEW] Express Routes under `backend/src/routes`:
- [NEW] [auth.routes.js](file:///e:/logistic/backend/src/routes/auth.routes.js)
- [NEW] [user.routes.js](file:///e:/logistic/backend/src/routes/user.routes.js)
- [NEW] [load.routes.js](file:///e:/logistic/backend/src/routes/load.routes.js)
- [NEW] [location.routes.js](file:///e:/logistic/backend/src/routes/location.routes.js)
- [NEW] [document.routes.js](file:///e:/logistic/backend/src/routes/document.routes.js)
- [NEW] [payment.routes.js](file:///e:/logistic/backend/src/routes/payment.routes.js)
- [NEW] [notification.routes.js](file:///e:/logistic/backend/src/routes/notification.routes.js)
- [NEW] [chat.routes.js](file:///e:/logistic/backend/src/routes/chat.routes.js)
- [NEW] [admin.routes.js](file:///e:/logistic/backend/src/routes/admin.routes.js)
- [NEW] [dispatch.routes.js](file:///e:/logistic/backend/src/routes/dispatch.routes.js)
- [NEW] [bid.routes.js](file:///e:/logistic/backend/src/routes/bid.routes.js)
- [NEW] [report.routes.js](file:///e:/logistic/backend/src/routes/report.routes.js)

---

### 2. Web Dashboard Layer (Next.js & Leaflet Maps)

We will initialize a modern, highly engaging Next.js web application inside `e:\logistic\web`. 

#### Features & Views:
- **Visual Design System**: Harmonic dark theme featuring glassmorphism elements, CSS animations, custom scrollbars, and dynamic layouts. Uses custom Google Fonts (Inter + Outfit).
- **Interactive Multi-Role Portal**:
  - **Shared Maps**: Multi-faceted Leaflet map with OpenStreetMap tiles. Renders driver locations as custom truck icons colored by speed/status (🟢 Green = On-route, 🟡 Yellow = Delayed, 🔴 Red = Stopped).
  - **Breadcrumbs & ETAs**: Draws breadcrumb trail (dashed blue line) connecting the driver's last 100 coordinates, and route line (solid orange line) to the final destination. Features real-time distance and Haversine-computed ETAs overlaying the status bar.
  - **Broker Panel**: Live load board, load creator, bid management, carrier reviews, and messaging.
  - **Dealer Panel**: New shipment requested, live tracking map, push toast alerts, invoice download.
  - **Dispatcher Control Room**: Map displaying all available drivers, HOS dashboard, manual assignment, proximity matching toggles.
  - **Admin Control Panel**: Real-time KPI counters (active drivers, revenue, pending items), user managers, settings, and rate configurations.
  - **Mobile Driver Simulator Integration**: A gorgeous simulated mobile screen embedded on the web dashboard to allow you to trigger mock GPS tracking, toggle location, capture signatures/photos, and chat with dispatch in real time!

---

### 3. Mobile Driver App (Expo React Native)

We will scaffold the React Native structure inside `e:\logistic\mobile` so that it is fully complete and deployable.

#### Key Modules:
- **Location Dispatcher**: Uses `expo-location` and `socket.io-client` to broadcast locations in the background every 30s during active loads. Slows down to 60s dynamically under 5 mph to optimize battery!
- **Driver Tasks**: Load acceptance/rejection, status updates (En Route → Arrived → Loaded → In Transit → Delivered), signature and camera capture, andCDL/insurance document manager.
- **Chat Interface**: Socket-powered dispatcher chat.

---

## Verification Plan

### Automated Tests & API Validation
- Create a database seed script (`backend/src/utils/seed.js`) to load beautiful sample users (brokers, dealers, dispatchers, drivers) and active loads.
- Run a live dev script using nodemon to verify API health endpoints.
- Test endpoint parameters using mock scripts or Postman collections.

### Manual Visual Verification
- Open the Next.js Web Dashboard.
- Sign in as a Broker / Dispatcher / Dealer and Admin to verify role protection and dashboard panels.
- Sign in as a Broker or Admin to set up Two-Factor Authentication, and verify the 2FA requirement during subsequent logins.
- Open the built-in Mobile Simulator to trigger GPS emits and observe the animated truck marker flying across the Leaflet map in real time!
- Verify the geofence circle outlines and watch as the truck entering a 500m zone triggers automatic pickup/delivery toasts and changes load statuses instantly.
