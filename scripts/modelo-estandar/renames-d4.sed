s/\(from\|join\) waste_request_items\b/\1 order_lines/g
s/\(from\|join\) waste_request_documents\b/\1 order_documents/g
s/\(from\|join\) waste_request_drafts\b/\1 order_drafts/g
s/\(from\|join\) waste_request_generador\b/\1 order_waste_generators/g
s/\(from\|join\) waste_request_notification_settings\b/\1 order_notification_settings/g
s/\(from\|join\) waste_requests\b/\1 orders/g
/^select 'doc.kind'/c\select 'doc.kind', document_kind || ':' || case when order_id is not null then 'request' else 'draft' end, count(*) from order_documents group by 2 order by 2;
/^select 'order.waste'/c\select 'order.waste', 'public_utility:' || coalesce(w.is_public_utility, false) || ':nuap:' || (w.nuap_code is not null) || ':contract:' || coalesce(w.contract_type, '-'), count(*) from orders o left join order_wastes w on w.order_id = o.id group by 2 order by 2;
/^select 'order.line', 'fulfilled'/c\select 'order.line', 'fulfilled', round(coalesce(sum(fulfilled_kg), 0), 2) from order_lines;
/^select 'order.line', 'with_treatment'/c\select 'order.line', 'with_treatment', count(*) from order_line_wastes where treatment_id is not null;
/^select 'order.line', 'with_site'/c\select 'order.line', 'with_site', count(*) from order_line_wastes where disposal_site_id is not null;
/^select 'kg.request_progress', 'delivered'/c\select 'kg.request_progress', 'delivered', round(coalesce(sum(fulfilled_kg), 0), 2) from orders;
