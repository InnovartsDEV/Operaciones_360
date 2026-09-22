/*
  Warnings:

  - The primary key for the `account` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `account` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `areas` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `areas` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `parent_id` column on the `areas` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `audit_logs` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `audit_logs` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `client_portal_accounts` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `client_portal_accounts` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `client_tariffs` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `client_tariffs` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `clients` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `clients` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `id_assigned_member` column on the `clients` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `disposal_site_waste_type` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `disposal_site_waste_type` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `disposal_sites` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `disposal_sites` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `driver_crew_members` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `driver_crew_members` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `driver_id` column on the `driver_crew_members` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `drivers` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `drivers` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `company_id` column on the `drivers` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `email_logs` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `email_logs` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `client_id` column on the `email_logs` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `fixed_route_crew_members` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `fixed_route_crew_members` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `fixed_route_stops` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `fixed_route_stops` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `fixed_routes` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `fixed_routes` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `disposal_site_id` column on the `fixed_routes` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `folio_counters` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The primary key for the `form_fields` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `form_fields` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `form_submissions` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `form_submissions` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `form_versions` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `form_versions` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `forms` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `forms` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `invitation` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `invitation` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `member` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `member` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `area_id` column on the `member` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `organization` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `organization` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `organization_role` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `organization_role` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `parameter_type_attributes` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `parameter_type_attributes` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `parameter_types` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `parameter_types` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `parameters` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `parameters` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `role_permission_overrides` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `role_permission_overrides` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `route_exclusions` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `route_exclusions` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `scales` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `scales` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `scheduled_service_counters` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The primary key for the `scheduled_service_crew_members` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `scheduled_service_crew_members` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `scheduled_service_discharges` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `scheduled_service_discharges` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `scheduled_service_results` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `scheduled_service_results` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `scheduled_services` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `scheduled_services` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `fixed_route_stop_id` column on the `scheduled_services` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `driver_id` column on the `scheduled_services` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `session` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `session` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `tariffs` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `tariffs` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `waste_type_id` column on the `tariffs` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `tratamiento_id` column on the `tariffs` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `transportation_companies` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `transportation_companies` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `transportation_company_emails` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `transportation_company_emails` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `transportation_company_phones` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `transportation_company_phones` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `tratamiento_tipo_residuo` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `tratamiento_tipo_residuo` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `tratamientos` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `tratamientos` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `two_factor` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `two_factor` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `user_preferences` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `user_preferences` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `users` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `users` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `vehicle_assigned` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `vehicle_assigned` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `vehicles` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `vehicles` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `verification` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `verification` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `waste_request_documents` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `waste_request_documents` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `waste_request_id` column on the `waste_request_documents` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `draft_id` column on the `waste_request_documents` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `waste_request_drafts` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `waste_request_drafts` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `waste_request_items` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `waste_request_items` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `tariff_id` column on the `waste_request_items` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `treatment_id` column on the `waste_request_items` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `disposal_site_id` column on the `waste_request_items` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `waste_request_notification_settings` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `waste_request_notification_settings` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `waste_requests` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `waste_requests` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `client_id` column on the `waste_requests` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `scheduled_vehicle_id` column on the `waste_requests` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `assigned_member_id` column on the `waste_requests` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `scheduled_service_id` column on the `waste_requests` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `zones` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `zones` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `parent_id` column on the `zones` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Changed the type of `userId` on the `account` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `client_id` on the `client_portal_accounts` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `user_id` on the `client_portal_accounts` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `client_id` on the `client_tariffs` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `tariff_id` on the `client_tariffs` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `waste_type_id` on the `disposal_site_waste_type` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `disposal_site_id` on the `disposal_site_waste_type` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `fixed_route_id` on the `fixed_route_crew_members` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `fixed_route_id` on the `fixed_route_stops` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `vehicle_id` on the `fixed_routes` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `driver_id` on the `fixed_routes` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `organization_id` on the `folio_counters` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `form_version_id` on the `form_fields` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `form_version_id` on the `form_submissions` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `form_id` on the `form_versions` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `organizationId` on the `invitation` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `inviterId` on the `invitation` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `organizationId` on the `member` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `userId` on the `member` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `parameter_type_id` on the `parameter_type_attributes` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `parameter_type_id` on the `parameters` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `fixed_route_stop_id` on the `route_exclusions` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `disposal_site_id` on the `scales` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `organization_id` on the `scheduled_service_counters` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `scheduled_service_id` on the `scheduled_service_crew_members` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `scheduled_service_result_id` on the `scheduled_service_discharges` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `scheduled_service_id` on the `scheduled_service_results` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `userId` on the `session` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `transportation_company_id` on the `transportation_company_emails` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `transportation_company_id` on the `transportation_company_phones` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `tratamiento_id` on the `tratamiento_tipo_residuo` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `waste_type_id` on the `tratamiento_tipo_residuo` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `userId` on the `two_factor` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `userId` on the `user_preferences` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `driver_id` on the `vehicle_assigned` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `vehicle_id` on the `vehicle_assigned` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `waste_request_id` on the `waste_request_items` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- DropForeignKey
ALTER TABLE "account" DROP CONSTRAINT "account_userId_fkey";

-- DropForeignKey
ALTER TABLE "areas" DROP CONSTRAINT "areas_parent_id_fkey";

-- DropForeignKey
ALTER TABLE "client_portal_accounts" DROP CONSTRAINT "client_portal_accounts_client_id_fkey";

-- DropForeignKey
ALTER TABLE "client_portal_accounts" DROP CONSTRAINT "client_portal_accounts_user_id_fkey";

-- DropForeignKey
ALTER TABLE "client_tariffs" DROP CONSTRAINT "client_tariffs_client_id_fkey";

-- DropForeignKey
ALTER TABLE "client_tariffs" DROP CONSTRAINT "client_tariffs_tariff_id_fkey";

-- DropForeignKey
ALTER TABLE "clients" DROP CONSTRAINT "clients_id_assigned_member_fkey";

-- DropForeignKey
ALTER TABLE "disposal_site_waste_type" DROP CONSTRAINT "disposal_site_waste_type_disposal_site_id_fkey";

-- DropForeignKey
ALTER TABLE "disposal_site_waste_type" DROP CONSTRAINT "disposal_site_waste_type_waste_type_id_fkey";

-- DropForeignKey
ALTER TABLE "driver_crew_members" DROP CONSTRAINT "driver_crew_members_driver_id_fkey";

-- DropForeignKey
ALTER TABLE "drivers" DROP CONSTRAINT "drivers_company_id_fkey";

-- DropForeignKey
ALTER TABLE "email_logs" DROP CONSTRAINT "email_logs_client_id_fkey";

-- DropForeignKey
ALTER TABLE "fixed_route_crew_members" DROP CONSTRAINT "fixed_route_crew_members_fixed_route_id_fkey";

-- DropForeignKey
ALTER TABLE "fixed_route_stops" DROP CONSTRAINT "fixed_route_stops_fixed_route_id_fkey";

-- DropForeignKey
ALTER TABLE "fixed_routes" DROP CONSTRAINT "fixed_routes_disposal_site_id_fkey";

-- DropForeignKey
ALTER TABLE "fixed_routes" DROP CONSTRAINT "fixed_routes_driver_id_fkey";

-- DropForeignKey
ALTER TABLE "fixed_routes" DROP CONSTRAINT "fixed_routes_vehicle_id_fkey";

-- DropForeignKey
ALTER TABLE "form_fields" DROP CONSTRAINT "form_fields_form_version_id_fkey";

-- DropForeignKey
ALTER TABLE "form_submissions" DROP CONSTRAINT "form_submissions_form_version_id_fkey";

-- DropForeignKey
ALTER TABLE "form_versions" DROP CONSTRAINT "form_versions_form_id_fkey";

-- DropForeignKey
ALTER TABLE "invitation" DROP CONSTRAINT "invitation_inviterId_fkey";

-- DropForeignKey
ALTER TABLE "invitation" DROP CONSTRAINT "invitation_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "member" DROP CONSTRAINT "member_area_id_fkey";

-- DropForeignKey
ALTER TABLE "member" DROP CONSTRAINT "member_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "member" DROP CONSTRAINT "member_userId_fkey";

-- DropForeignKey
ALTER TABLE "parameter_type_attributes" DROP CONSTRAINT "parameter_type_attributes_parameter_type_id_fkey";

-- DropForeignKey
ALTER TABLE "parameters" DROP CONSTRAINT "parameters_parameter_type_id_fkey";

-- DropForeignKey
ALTER TABLE "route_exclusions" DROP CONSTRAINT "route_exclusions_fixed_route_stop_id_fkey";

-- DropForeignKey
ALTER TABLE "scales" DROP CONSTRAINT "scales_disposal_site_id_fkey";

-- DropForeignKey
ALTER TABLE "scheduled_service_crew_members" DROP CONSTRAINT "scheduled_service_crew_members_scheduled_service_id_fkey";

-- DropForeignKey
ALTER TABLE "scheduled_service_discharges" DROP CONSTRAINT "scheduled_service_discharges_scheduled_service_result_id_fkey";

-- DropForeignKey
ALTER TABLE "scheduled_service_results" DROP CONSTRAINT "scheduled_service_results_scheduled_service_id_fkey";

-- DropForeignKey
ALTER TABLE "scheduled_services" DROP CONSTRAINT "scheduled_services_driver_id_fkey";

-- DropForeignKey
ALTER TABLE "scheduled_services" DROP CONSTRAINT "scheduled_services_fixed_route_stop_id_fkey";

-- DropForeignKey
ALTER TABLE "session" DROP CONSTRAINT "session_userId_fkey";

-- DropForeignKey
ALTER TABLE "tariffs" DROP CONSTRAINT "tariffs_tratamiento_id_fkey";

-- DropForeignKey
ALTER TABLE "tariffs" DROP CONSTRAINT "tariffs_waste_type_id_fkey";

-- DropForeignKey
ALTER TABLE "transportation_company_emails" DROP CONSTRAINT "transportation_company_emails_transportation_company_id_fkey";

-- DropForeignKey
ALTER TABLE "transportation_company_phones" DROP CONSTRAINT "transportation_company_phones_transportation_company_id_fkey";

-- DropForeignKey
ALTER TABLE "tratamiento_tipo_residuo" DROP CONSTRAINT "tratamiento_tipo_residuo_tratamiento_id_fkey";

-- DropForeignKey
ALTER TABLE "tratamiento_tipo_residuo" DROP CONSTRAINT "tratamiento_tipo_residuo_waste_type_id_fkey";

-- DropForeignKey
ALTER TABLE "two_factor" DROP CONSTRAINT "two_factor_userId_fkey";

-- DropForeignKey
ALTER TABLE "user_preferences" DROP CONSTRAINT "user_preferences_userId_fkey";

-- DropForeignKey
ALTER TABLE "vehicle_assigned" DROP CONSTRAINT "vehicle_assigned_driver_id_fkey";

-- DropForeignKey
ALTER TABLE "vehicle_assigned" DROP CONSTRAINT "vehicle_assigned_vehicle_id_fkey";

-- DropForeignKey
ALTER TABLE "waste_request_documents" DROP CONSTRAINT "waste_request_documents_draft_id_fkey";

-- DropForeignKey
ALTER TABLE "waste_request_documents" DROP CONSTRAINT "waste_request_documents_waste_request_id_fkey";

-- DropForeignKey
ALTER TABLE "waste_request_items" DROP CONSTRAINT "waste_request_items_disposal_site_id_fkey";

-- DropForeignKey
ALTER TABLE "waste_request_items" DROP CONSTRAINT "waste_request_items_tariff_id_fkey";

-- DropForeignKey
ALTER TABLE "waste_request_items" DROP CONSTRAINT "waste_request_items_treatment_id_fkey";

-- DropForeignKey
ALTER TABLE "waste_request_items" DROP CONSTRAINT "waste_request_items_waste_request_id_fkey";

-- DropForeignKey
ALTER TABLE "waste_requests" DROP CONSTRAINT "waste_requests_assigned_member_id_fkey";

-- DropForeignKey
ALTER TABLE "waste_requests" DROP CONSTRAINT "waste_requests_client_id_fkey";

-- DropForeignKey
ALTER TABLE "waste_requests" DROP CONSTRAINT "waste_requests_scheduled_service_id_fkey";

-- DropForeignKey
ALTER TABLE "waste_requests" DROP CONSTRAINT "waste_requests_scheduled_vehicle_id_fkey";

-- DropForeignKey
ALTER TABLE "zones" DROP CONSTRAINT "zones_parent_id_fkey";

-- AlterTable
ALTER TABLE "account" DROP CONSTRAINT "account_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "userId",
ADD COLUMN     "userId" UUID NOT NULL,
ADD CONSTRAINT "account_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "areas" DROP CONSTRAINT "areas_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "parent_id",
ADD COLUMN     "parent_id" UUID,
ADD CONSTRAINT "areas_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "audit_logs" DROP CONSTRAINT "audit_logs_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "client_portal_accounts" DROP CONSTRAINT "client_portal_accounts_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "client_id",
ADD COLUMN     "client_id" UUID NOT NULL,
DROP COLUMN "user_id",
ADD COLUMN     "user_id" UUID NOT NULL,
ADD CONSTRAINT "client_portal_accounts_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "client_tariffs" DROP CONSTRAINT "client_tariffs_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "client_id",
ADD COLUMN     "client_id" UUID NOT NULL,
DROP COLUMN "tariff_id",
ADD COLUMN     "tariff_id" UUID NOT NULL,
ADD CONSTRAINT "client_tariffs_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "clients" DROP CONSTRAINT "clients_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "id_assigned_member",
ADD COLUMN     "id_assigned_member" UUID,
ADD CONSTRAINT "clients_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "disposal_site_waste_type" DROP CONSTRAINT "disposal_site_waste_type_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "waste_type_id",
ADD COLUMN     "waste_type_id" UUID NOT NULL,
DROP COLUMN "disposal_site_id",
ADD COLUMN     "disposal_site_id" UUID NOT NULL,
ADD CONSTRAINT "disposal_site_waste_type_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "disposal_sites" DROP CONSTRAINT "disposal_sites_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "disposal_sites_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "driver_crew_members" DROP CONSTRAINT "driver_crew_members_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "driver_id",
ADD COLUMN     "driver_id" UUID,
ADD CONSTRAINT "driver_crew_members_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "drivers" DROP CONSTRAINT "drivers_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "company_id",
ADD COLUMN     "company_id" UUID,
ADD CONSTRAINT "drivers_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "email_logs" DROP CONSTRAINT "email_logs_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "client_id",
ADD COLUMN     "client_id" UUID,
ADD CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "fixed_route_crew_members" DROP CONSTRAINT "fixed_route_crew_members_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "fixed_route_id",
ADD COLUMN     "fixed_route_id" UUID NOT NULL,
ADD CONSTRAINT "fixed_route_crew_members_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "fixed_route_stops" DROP CONSTRAINT "fixed_route_stops_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "fixed_route_id",
ADD COLUMN     "fixed_route_id" UUID NOT NULL,
ADD CONSTRAINT "fixed_route_stops_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "fixed_routes" DROP CONSTRAINT "fixed_routes_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "vehicle_id",
ADD COLUMN     "vehicle_id" UUID NOT NULL,
DROP COLUMN "disposal_site_id",
ADD COLUMN     "disposal_site_id" UUID,
DROP COLUMN "driver_id",
ADD COLUMN     "driver_id" UUID NOT NULL,
ADD CONSTRAINT "fixed_routes_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "folio_counters" DROP CONSTRAINT "folio_counters_pkey",
DROP COLUMN "organization_id",
ADD COLUMN     "organization_id" UUID NOT NULL,
ADD CONSTRAINT "folio_counters_pkey" PRIMARY KEY ("organization_id");

-- AlterTable
ALTER TABLE "form_fields" DROP CONSTRAINT "form_fields_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "form_version_id",
ADD COLUMN     "form_version_id" UUID NOT NULL,
ADD CONSTRAINT "form_fields_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "form_submissions" DROP CONSTRAINT "form_submissions_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "form_version_id",
ADD COLUMN     "form_version_id" UUID NOT NULL,
ADD CONSTRAINT "form_submissions_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "form_versions" DROP CONSTRAINT "form_versions_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "form_id",
ADD COLUMN     "form_id" UUID NOT NULL,
ADD CONSTRAINT "form_versions_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "forms" DROP CONSTRAINT "forms_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "forms_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "invitation" DROP CONSTRAINT "invitation_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "organizationId",
ADD COLUMN     "organizationId" UUID NOT NULL,
DROP COLUMN "inviterId",
ADD COLUMN     "inviterId" UUID NOT NULL,
ADD CONSTRAINT "invitation_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "member" DROP CONSTRAINT "member_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "organizationId",
ADD COLUMN     "organizationId" UUID NOT NULL,
DROP COLUMN "userId",
ADD COLUMN     "userId" UUID NOT NULL,
DROP COLUMN "area_id",
ADD COLUMN     "area_id" UUID,
ADD CONSTRAINT "member_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "organization" DROP CONSTRAINT "organization_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "organization_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "organization_role" DROP CONSTRAINT "organization_role_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "organization_role_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "parameter_type_attributes" DROP CONSTRAINT "parameter_type_attributes_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "parameter_type_id",
ADD COLUMN     "parameter_type_id" UUID NOT NULL,
ADD CONSTRAINT "parameter_type_attributes_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "parameter_types" DROP CONSTRAINT "parameter_types_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "parameter_types_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "parameters" DROP CONSTRAINT "parameters_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "parameter_type_id",
ADD COLUMN     "parameter_type_id" UUID NOT NULL,
ADD CONSTRAINT "parameters_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "role_permission_overrides" DROP CONSTRAINT "role_permission_overrides_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "role_permission_overrides_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "route_exclusions" DROP CONSTRAINT "route_exclusions_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "fixed_route_stop_id",
ADD COLUMN     "fixed_route_stop_id" UUID NOT NULL,
ADD CONSTRAINT "route_exclusions_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "scales" DROP CONSTRAINT "scales_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "disposal_site_id",
ADD COLUMN     "disposal_site_id" UUID NOT NULL,
ADD CONSTRAINT "scales_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "scheduled_service_counters" DROP CONSTRAINT "scheduled_service_counters_pkey",
DROP COLUMN "organization_id",
ADD COLUMN     "organization_id" UUID NOT NULL,
ADD CONSTRAINT "scheduled_service_counters_pkey" PRIMARY KEY ("organization_id");

-- AlterTable
ALTER TABLE "scheduled_service_crew_members" DROP CONSTRAINT "scheduled_service_crew_members_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "scheduled_service_id",
ADD COLUMN     "scheduled_service_id" UUID NOT NULL,
ADD CONSTRAINT "scheduled_service_crew_members_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "scheduled_service_discharges" DROP CONSTRAINT "scheduled_service_discharges_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "scheduled_service_result_id",
ADD COLUMN     "scheduled_service_result_id" UUID NOT NULL,
ADD CONSTRAINT "scheduled_service_discharges_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "scheduled_service_results" DROP CONSTRAINT "scheduled_service_results_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "scheduled_service_id",
ADD COLUMN     "scheduled_service_id" UUID NOT NULL,
ADD CONSTRAINT "scheduled_service_results_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "scheduled_services" DROP CONSTRAINT "scheduled_services_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "fixed_route_stop_id",
ADD COLUMN     "fixed_route_stop_id" UUID,
DROP COLUMN "driver_id",
ADD COLUMN     "driver_id" UUID,
ADD CONSTRAINT "scheduled_services_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "session" DROP CONSTRAINT "session_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "userId",
ADD COLUMN     "userId" UUID NOT NULL,
ADD CONSTRAINT "session_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "tariffs" DROP CONSTRAINT "tariffs_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "waste_type_id",
ADD COLUMN     "waste_type_id" UUID,
DROP COLUMN "tratamiento_id",
ADD COLUMN     "tratamiento_id" UUID,
ADD CONSTRAINT "tariffs_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "transportation_companies" DROP CONSTRAINT "transportation_companies_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "transportation_companies_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "transportation_company_emails" DROP CONSTRAINT "transportation_company_emails_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "transportation_company_id",
ADD COLUMN     "transportation_company_id" UUID NOT NULL,
ADD CONSTRAINT "transportation_company_emails_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "transportation_company_phones" DROP CONSTRAINT "transportation_company_phones_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "transportation_company_id",
ADD COLUMN     "transportation_company_id" UUID NOT NULL,
ADD CONSTRAINT "transportation_company_phones_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "tratamiento_tipo_residuo" DROP CONSTRAINT "tratamiento_tipo_residuo_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "tratamiento_id",
ADD COLUMN     "tratamiento_id" UUID NOT NULL,
DROP COLUMN "waste_type_id",
ADD COLUMN     "waste_type_id" UUID NOT NULL,
ADD CONSTRAINT "tratamiento_tipo_residuo_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "tratamientos" DROP CONSTRAINT "tratamientos_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "tratamientos_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "two_factor" DROP CONSTRAINT "two_factor_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "userId",
ADD COLUMN     "userId" UUID NOT NULL,
ADD CONSTRAINT "two_factor_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "user_preferences" DROP CONSTRAINT "user_preferences_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "userId",
ADD COLUMN     "userId" UUID NOT NULL,
ADD CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "users" DROP CONSTRAINT "users_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "vehicle_assigned" DROP CONSTRAINT "vehicle_assigned_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "driver_id",
ADD COLUMN     "driver_id" UUID NOT NULL,
DROP COLUMN "vehicle_id",
ADD COLUMN     "vehicle_id" UUID NOT NULL,
ADD CONSTRAINT "vehicle_assigned_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "vehicles" DROP CONSTRAINT "vehicles_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "verification" DROP CONSTRAINT "verification_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "verification_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "waste_request_documents" DROP CONSTRAINT "waste_request_documents_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "waste_request_id",
ADD COLUMN     "waste_request_id" UUID,
DROP COLUMN "draft_id",
ADD COLUMN     "draft_id" UUID,
ADD CONSTRAINT "waste_request_documents_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "waste_request_drafts" DROP CONSTRAINT "waste_request_drafts_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "waste_request_drafts_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "waste_request_items" DROP CONSTRAINT "waste_request_items_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "waste_request_id",
ADD COLUMN     "waste_request_id" UUID NOT NULL,
DROP COLUMN "tariff_id",
ADD COLUMN     "tariff_id" UUID,
DROP COLUMN "treatment_id",
ADD COLUMN     "treatment_id" UUID,
DROP COLUMN "disposal_site_id",
ADD COLUMN     "disposal_site_id" UUID,
ADD CONSTRAINT "waste_request_items_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "waste_request_notification_settings" DROP CONSTRAINT "waste_request_notification_settings_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
ADD CONSTRAINT "waste_request_notification_settings_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "waste_requests" DROP CONSTRAINT "waste_requests_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "client_id",
ADD COLUMN     "client_id" UUID,
DROP COLUMN "scheduled_vehicle_id",
ADD COLUMN     "scheduled_vehicle_id" UUID,
DROP COLUMN "assigned_member_id",
ADD COLUMN     "assigned_member_id" UUID,
DROP COLUMN "scheduled_service_id",
ADD COLUMN     "scheduled_service_id" UUID,
ADD CONSTRAINT "waste_requests_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "zones" DROP CONSTRAINT "zones_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT uuidv7(),
DROP COLUMN "parent_id",
ADD COLUMN     "parent_id" UUID,
ADD CONSTRAINT "zones_pkey" PRIMARY KEY ("id");

-- CreateIndex
CREATE INDEX "areas_parent_id_idx" ON "areas"("parent_id");

-- CreateIndex
CREATE INDEX "client_portal_accounts_user_id_idx" ON "client_portal_accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "client_portal_accounts_client_id_user_id_key" ON "client_portal_accounts"("client_id", "user_id");

-- CreateIndex
CREATE INDEX "client_tariffs_tariff_id_idx" ON "client_tariffs"("tariff_id");

-- CreateIndex
CREATE UNIQUE INDEX "client_tariffs_client_id_tariff_id_key" ON "client_tariffs"("client_id", "tariff_id");

-- CreateIndex
CREATE INDEX "clients_id_assigned_member_idx" ON "clients"("id_assigned_member");

-- CreateIndex
CREATE UNIQUE INDEX "disposal_site_waste_type_waste_type_id_key" ON "disposal_site_waste_type"("waste_type_id");

-- CreateIndex
CREATE INDEX "disposal_site_waste_type_disposal_site_id_idx" ON "disposal_site_waste_type"("disposal_site_id");

-- CreateIndex
CREATE INDEX "driver_crew_members_driver_id_idx" ON "driver_crew_members"("driver_id");

-- CreateIndex
CREATE INDEX "drivers_company_id_idx" ON "drivers"("company_id");

-- CreateIndex
CREATE INDEX "email_logs_client_id_queued_at_idx" ON "email_logs"("client_id", "queued_at");

-- CreateIndex
CREATE INDEX "fixed_route_crew_members_fixed_route_id_idx" ON "fixed_route_crew_members"("fixed_route_id");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_route_stops_fixed_route_id_client_id_key" ON "fixed_route_stops"("fixed_route_id", "client_id");

-- CreateIndex
CREATE INDEX "fixed_routes_vehicle_id_idx" ON "fixed_routes"("vehicle_id");

-- CreateIndex
CREATE INDEX "fixed_routes_driver_id_idx" ON "fixed_routes"("driver_id");

-- CreateIndex
CREATE INDEX "fixed_routes_disposal_site_id_idx" ON "fixed_routes"("disposal_site_id");

-- CreateIndex
CREATE INDEX "form_fields_form_version_id_idx" ON "form_fields"("form_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "form_fields_form_version_id_key_key" ON "form_fields"("form_version_id", "key");

-- CreateIndex
CREATE INDEX "form_submissions_form_version_id_idx" ON "form_submissions"("form_version_id");

-- CreateIndex
CREATE INDEX "form_versions_form_id_idx" ON "form_versions"("form_id");

-- CreateIndex
CREATE UNIQUE INDEX "form_versions_form_id_version_key" ON "form_versions"("form_id", "version");

-- CreateIndex
CREATE INDEX "invitation_organizationId_idx" ON "invitation"("organizationId");

-- CreateIndex
CREATE INDEX "invitation_inviterId_idx" ON "invitation"("inviterId");

-- CreateIndex
CREATE INDEX "member_organizationId_idx" ON "member"("organizationId");

-- CreateIndex
CREATE INDEX "member_userId_idx" ON "member"("userId");

-- CreateIndex
CREATE INDEX "member_area_id_idx" ON "member"("area_id");

-- CreateIndex
CREATE UNIQUE INDEX "member_organizationId_userId_key" ON "member"("organizationId", "userId");

-- CreateIndex
CREATE INDEX "parameter_type_attributes_parameter_type_id_idx" ON "parameter_type_attributes"("parameter_type_id");

-- CreateIndex
CREATE INDEX "parameters_parameter_type_id_idx" ON "parameters"("parameter_type_id");

-- CreateIndex
CREATE INDEX "parameters_organization_id_parameter_type_id_deleted_at_idx" ON "parameters"("organization_id", "parameter_type_id", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "route_exclusions_fixed_route_stop_id_date_key" ON "route_exclusions"("fixed_route_stop_id", "date");

-- CreateIndex
CREATE INDEX "scales_disposal_site_id_idx" ON "scales"("disposal_site_id");

-- CreateIndex
CREATE INDEX "scheduled_service_crew_members_scheduled_service_id_idx" ON "scheduled_service_crew_members"("scheduled_service_id");

-- CreateIndex
CREATE INDEX "scheduled_service_discharges_scheduled_service_result_id_idx" ON "scheduled_service_discharges"("scheduled_service_result_id");

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_service_results_scheduled_service_id_key" ON "scheduled_service_results"("scheduled_service_id");

-- CreateIndex
CREATE INDEX "scheduled_services_driver_id_idx" ON "scheduled_services"("driver_id");

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_services_fixed_route_stop_id_service_date_key" ON "scheduled_services"("fixed_route_stop_id", "service_date");

-- CreateIndex
CREATE INDEX "session_userId_idx" ON "session"("userId");

-- CreateIndex
CREATE INDEX "tariffs_waste_type_id_idx" ON "tariffs"("waste_type_id");

-- CreateIndex
CREATE INDEX "tariffs_tratamiento_id_idx" ON "tariffs"("tratamiento_id");

-- CreateIndex
CREATE INDEX "transportation_company_emails_transportation_company_id_idx" ON "transportation_company_emails"("transportation_company_id");

-- CreateIndex
CREATE INDEX "transportation_company_phones_transportation_company_id_idx" ON "transportation_company_phones"("transportation_company_id");

-- CreateIndex
CREATE INDEX "tratamiento_tipo_residuo_waste_type_id_idx" ON "tratamiento_tipo_residuo"("waste_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "tratamiento_tipo_residuo_tratamiento_id_waste_type_id_key" ON "tratamiento_tipo_residuo"("tratamiento_id", "waste_type_id");

-- CreateIndex
CREATE INDEX "two_factor_userId_idx" ON "two_factor"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "user_preferences_userId_key" ON "user_preferences"("userId");

-- CreateIndex
CREATE INDEX "vehicle_assigned_driver_id_idx" ON "vehicle_assigned"("driver_id");

-- CreateIndex
CREATE INDEX "vehicle_assigned_vehicle_id_idx" ON "vehicle_assigned"("vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_assigned_driver_id_vehicle_id_key" ON "vehicle_assigned"("driver_id", "vehicle_id") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "waste_request_documents_waste_request_id_idx" ON "waste_request_documents"("waste_request_id");

-- CreateIndex
CREATE INDEX "waste_request_documents_draft_id_idx" ON "waste_request_documents"("draft_id");

-- CreateIndex
CREATE INDEX "waste_request_items_waste_request_id_idx" ON "waste_request_items"("waste_request_id");

-- CreateIndex
CREATE INDEX "waste_request_items_tariff_id_idx" ON "waste_request_items"("tariff_id");

-- CreateIndex
CREATE INDEX "waste_request_items_treatment_id_idx" ON "waste_request_items"("treatment_id");

-- CreateIndex
CREATE INDEX "waste_request_items_disposal_site_id_idx" ON "waste_request_items"("disposal_site_id");

-- CreateIndex
CREATE INDEX "waste_requests_client_id_idx" ON "waste_requests"("client_id");

-- CreateIndex
CREATE INDEX "waste_requests_assigned_member_id_idx" ON "waste_requests"("assigned_member_id");

-- CreateIndex
CREATE INDEX "waste_requests_scheduled_vehicle_id_idx" ON "waste_requests"("scheduled_vehicle_id");

-- CreateIndex
CREATE INDEX "waste_requests_scheduled_service_id_idx" ON "waste_requests"("scheduled_service_id");

-- CreateIndex
CREATE INDEX "zones_parent_id_idx" ON "zones"("parent_id");

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "two_factor" ADD CONSTRAINT "two_factor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parameter_type_attributes" ADD CONSTRAINT "parameter_type_attributes_parameter_type_id_fkey" FOREIGN KEY ("parameter_type_id") REFERENCES "parameter_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_parameter_type_id_fkey" FOREIGN KEY ("parameter_type_id") REFERENCES "parameter_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "areas" ADD CONSTRAINT "areas_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "zones" ADD CONSTRAINT "zones_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "zones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scales" ADD CONSTRAINT "scales_disposal_site_id_fkey" FOREIGN KEY ("disposal_site_id") REFERENCES "disposal_sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_id_assigned_member_fkey" FOREIGN KEY ("id_assigned_member") REFERENCES "member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_assigned_member_id_fkey" FOREIGN KEY ("assigned_member_id") REFERENCES "member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_scheduled_vehicle_id_fkey" FOREIGN KEY ("scheduled_vehicle_id") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_scheduled_service_id_fkey" FOREIGN KEY ("scheduled_service_id") REFERENCES "scheduled_services"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_items" ADD CONSTRAINT "waste_request_items_waste_request_id_fkey" FOREIGN KEY ("waste_request_id") REFERENCES "waste_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_items" ADD CONSTRAINT "waste_request_items_tariff_id_fkey" FOREIGN KEY ("tariff_id") REFERENCES "tariffs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_items" ADD CONSTRAINT "waste_request_items_treatment_id_fkey" FOREIGN KEY ("treatment_id") REFERENCES "tratamientos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_items" ADD CONSTRAINT "waste_request_items_disposal_site_id_fkey" FOREIGN KEY ("disposal_site_id") REFERENCES "disposal_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_documents" ADD CONSTRAINT "waste_request_documents_waste_request_id_fkey" FOREIGN KEY ("waste_request_id") REFERENCES "waste_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_documents" ADD CONSTRAINT "waste_request_documents_draft_id_fkey" FOREIGN KEY ("draft_id") REFERENCES "waste_request_drafts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_portal_accounts" ADD CONSTRAINT "client_portal_accounts_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_portal_accounts" ADD CONSTRAINT "client_portal_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "parameters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_tratamiento_id_fkey" FOREIGN KEY ("tratamiento_id") REFERENCES "tratamientos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_tariffs" ADD CONSTRAINT "client_tariffs_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_tariffs" ADD CONSTRAINT "client_tariffs_tariff_id_fkey" FOREIGN KEY ("tariff_id") REFERENCES "tariffs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tratamiento_tipo_residuo" ADD CONSTRAINT "tratamiento_tipo_residuo_tratamiento_id_fkey" FOREIGN KEY ("tratamiento_id") REFERENCES "tratamientos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tratamiento_tipo_residuo" ADD CONSTRAINT "tratamiento_tipo_residuo_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disposal_site_waste_type" ADD CONSTRAINT "disposal_site_waste_type_disposal_site_id_fkey" FOREIGN KEY ("disposal_site_id") REFERENCES "disposal_sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disposal_site_waste_type" ADD CONSTRAINT "disposal_site_waste_type_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_routes" ADD CONSTRAINT "fixed_routes_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_routes" ADD CONSTRAINT "fixed_routes_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_routes" ADD CONSTRAINT "fixed_routes_disposal_site_id_fkey" FOREIGN KEY ("disposal_site_id") REFERENCES "disposal_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_route_crew_members" ADD CONSTRAINT "fixed_route_crew_members_fixed_route_id_fkey" FOREIGN KEY ("fixed_route_id") REFERENCES "fixed_routes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_route_stops" ADD CONSTRAINT "fixed_route_stops_fixed_route_id_fkey" FOREIGN KEY ("fixed_route_id") REFERENCES "fixed_routes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_exclusions" ADD CONSTRAINT "route_exclusions_fixed_route_stop_id_fkey" FOREIGN KEY ("fixed_route_stop_id") REFERENCES "fixed_route_stops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_services" ADD CONSTRAINT "scheduled_services_fixed_route_stop_id_fkey" FOREIGN KEY ("fixed_route_stop_id") REFERENCES "fixed_route_stops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_services" ADD CONSTRAINT "scheduled_services_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_service_crew_members" ADD CONSTRAINT "scheduled_service_crew_members_scheduled_service_id_fkey" FOREIGN KEY ("scheduled_service_id") REFERENCES "scheduled_services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_service_results" ADD CONSTRAINT "scheduled_service_results_scheduled_service_id_fkey" FOREIGN KEY ("scheduled_service_id") REFERENCES "scheduled_services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_service_discharges" ADD CONSTRAINT "scheduled_service_discharges_scheduled_service_result_id_fkey" FOREIGN KEY ("scheduled_service_result_id") REFERENCES "scheduled_service_results"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "transportation_companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_crew_members" ADD CONSTRAINT "driver_crew_members_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transportation_company_phones" ADD CONSTRAINT "transportation_company_phones_transportation_company_id_fkey" FOREIGN KEY ("transportation_company_id") REFERENCES "transportation_companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transportation_company_emails" ADD CONSTRAINT "transportation_company_emails_transportation_company_id_fkey" FOREIGN KEY ("transportation_company_id") REFERENCES "transportation_companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_assigned" ADD CONSTRAINT "vehicle_assigned_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_assigned" ADD CONSTRAINT "vehicle_assigned_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_versions" ADD CONSTRAINT "form_versions_form_id_fkey" FOREIGN KEY ("form_id") REFERENCES "forms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_fields" ADD CONSTRAINT "form_fields_form_version_id_fkey" FOREIGN KEY ("form_version_id") REFERENCES "form_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_submissions" ADD CONSTRAINT "form_submissions_form_version_id_fkey" FOREIGN KEY ("form_version_id") REFERENCES "form_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
