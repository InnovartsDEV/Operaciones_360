s/\(from\|join\) fixed_route_stop_waste_types\b/\1 route_template_stop_lines/g
s/\(from\|join\) fixed_route_crew_members\b/\1 route_template_crew_members/g
s/\(from\|join\) fixed_route_stops\b/\1 route_template_stops/g
s/\(from\|join\) fixed_routes\b/\1 route_templates/g
s/\(from\|join\) route_exclusions\b/\1 route_exceptions/g
s/\(from\|join\) client_delivery_window_wastes\b/\1 receiving_window_lines/g
s/\(from\|join\) client_delivery_windows\b/\1 receiving_windows/g
s/\(from\|join\) waste_request_delivery_proposal_trip_wastes\b/\1 schedule_proposal_item_lines/g
s/\(from\|join\) waste_request_delivery_proposal_trips\b/\1 schedule_proposal_items/g
s/\(from\|join\) waste_request_delivery_proposals\b/\1 schedule_proposals/g
s/where replaces_fixed_route_id is not null/where replaces_route_template_id is not null/
s/where replaces_delivery_window_id is not null/where replaces_receiving_window_id is not null/
s/where created_fixed_route_id is not null/where created_route_template_id is not null/
s/\(from\|join\) scheduled_service_result_photos\b/\1 stop_evidences/g
s/\(from\|join\) scheduled_services\b/\1 trip_stops/g
s/where delivery_window_id is not null/where receiving_window_id is not null/
s/where replaces_scheduled_service_id is not null/where replaces_trip_stop_id is not null/
s/\(from\|join\) disposal_trips\b/\1 weighings/g
s/on t\.id = e\.trip_id/on t.id = e.weighing_id/
s/\(from\|join\) scheduled_service_waste_types\b/\1 trip_stop_lines/g
s/\(from\|join\) scheduled_service_discharges\b/\1 stop_collections/g
s/\(from\|join\) disposal_trip_entries\b/\1 weighing_entries/g
s/select 'disposal_sites', count(\*) from locations union all/select 'disposal_sites', count(*) from locations where kind = 'FACILITY' union all/
