s/select 'tarifa_residuo', count(\*) from tarifa_residuo union all/select 'tarifa_residuo', count(*) from tariffs where basis = 'ITEM_UNIT' union all/
s/select 'tarifa_vehiculo', count(\*) from tarifa_vehiculo union all/select 'tarifa_vehiculo', count(*) from tariffs where basis = 'VEHICLE_TYPE' union all/
s/select 'cliente_tarifa_version', count(\*) from cliente_tarifa_version$/select 'cliente_tarifa_version', count(*) from client_tariff_versions/
