# Role & Permission Matrix (Web + Mobile)

All permissions are enforced server-side via PostgreSQL `roles.permissions` JSONB and `roles.record_scope`.

| Role | Dashboard | Orders / Sales | Expenses | Payouts | Attendance & Breaks | Leave | HR Admin (Shifts/Policies/Devices) |
|---|---|---|---|---|---|---|---|
| **Super Admin / Founder** | Full + HR Overview | All (`all` scope) | All + Approve | All + Settle | View All + Approve Corrections | Approve / Reject All | Full Control |
| **Sales Manager** | Team KPIs | Team (`team` scope) | Own + View | View | Self Check-In/Out + Team View | Self + Team View | View Only |
| **Sales Officer** | Personal KPIs | Assigned (`assigned` scope) | Own | None | Self Check-In/Out + Breaks | Self Apply / Cancel | None |
| **Finance Manager** | Financial KPIs | View All | All + Approve | All + Settle | Self Check-In/Out + Breaks | Self Apply / Cancel | Overtime Reports |
| **Project Manager** | Delivery KPIs | View All | Own | Assigned / View | Self Check-In/Out + Breaks | Self Apply / Cancel | Shift View |
| **Employee / Freelancer** | Employee Self-Service | Assigned Only | Own | Assigned Only | Self Check-In/Out + Breaks + Corrections | Self Apply / Cancel / Balance | None |
