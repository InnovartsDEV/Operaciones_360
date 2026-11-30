s/\(from\|join\) transportation_companies\b/\1 carriers/g
s/\(from\|join\) vehicle_assigned\b/\1 vehicle_assignments/g
s/\(from\|join\) driver_crew_members\b/\1 crew_members/g
/'vehicles_with_documents'/c\select 'case', 'vehicles_with_documents', count(distinct vehicle_id) from resource_documents where vehicle_id is not null;
/^select 'doc.vehicle'/c\select 'doc.vehicle', v.plate || ':' || d.type || ':' || to_char(d.expires_at, 'YYYY-MM-DD') || ':' || d.file_name || ':' || d.uploaded_by, 1 from resource_documents d join vehicles v on v.id = d.vehicle_id order by 2;
