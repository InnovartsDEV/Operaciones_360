import {
    LayoutGrid,
    Users,
    Server,
    Sparkles,
    LandPlot,
    Map,
    Warehouse,
    Scale,
    Building2,
    Tag,
    Beaker,
    ClipboardList,
    SlidersHorizontal,
    UserCircle,
    ShieldCheck,
    History,
    UserCog,
    Settings,
    Palette,
    Truck,
    IdCard,
    Factory,
    Route as RouteIcon,
    CalendarDays,
    FileText,
    BarChart3,
    Mail,
    type LucideIcon,
} from 'lucide-react';

export type NavLink = {
    to: string;
    label: string;
    icon: LucideIcon;
    resource?: string | string[];
    superadminOnly?: boolean;
    adminOnly?: boolean;
};

export type NavGroup = {
    label: string;
    icon: LucideIcon;
    defaultOpen: boolean;
    items: NavLink[];
};

export const NAV_GROUPS: NavGroup[] = [
    {
        label: 'Operación',
        icon: LayoutGrid,
        defaultOpen: true,
        items: [
            { to: '/scales', label: 'Básculas y pesaje', icon: Scale, resource: ['scale', 'weighing'] },
            { to: '/assistant', label: 'Asistente IA', icon: Sparkles, superadminOnly: true },
            { to: '/areas', label: 'Áreas', icon: LandPlot, resource: 'area' },
            { to: '/zones', label: 'Zonas', icon: Map, resource: 'zone' },
            { to: '/disposal-sites', label: 'Celdas de disposición', icon: Warehouse, resource: 'disposalSite' },
            { to: '/clients', label: 'Clientes', icon: Building2, resource: 'client' },
            { to: '/tariffs', label: 'Tarifas', icon: Tag, resource: 'tariff' },
            { to: '/treatments', label: 'Tratamientos', icon: Beaker, resource: 'treatment' },
            { to: '/waste-requests', label: 'Solicitudes', icon: ClipboardList, resource: 'wasteRequest' },
            { to: '/parameters', label: 'Parámetros', icon: SlidersHorizontal, resource: 'parameter' },
            { to: '/vehicles', label: 'Vehículos', icon: Truck, resource: 'vehicle' },
            { to: '/drivers', label: 'Conductores', icon: IdCard, resource: 'driver' },
            {
                to: '/transportation-companies',
                label: 'Empresas de transporte',
                icon: Factory,
                resource: 'transportationCompany',
            },
            { to: '/fixed-routes', label: 'Rutas fijas', icon: RouteIcon, resource: 'fixedRoute' },
            { to: '/route-schedule', label: 'Programación', icon: CalendarDays, resource: 'fixedRoute' },
            { to: '/forms', label: 'Formularios', icon: FileText, resource: ['form', 'formSubmission'] },
        ],
    },
    {
        label: 'Administración',
        icon: Users,
        defaultOpen: true,
        items: [
            { to: '/members', label: 'Miembros', icon: UserCircle, resource: 'member' },
            { to: '/roles', label: 'Roles', icon: ShieldCheck, resource: 'ac' },
            { to: '/reports', label: 'Reportes', icon: BarChart3, resource: 'reports' },
            { to: '/audit-log', label: 'Auditoría', icon: History, resource: 'auditLog' },
            { to: '/notifications', label: 'Notificaciones', icon: Mail, resource: 'notification' },
            { to: '/branding', label: 'Apariencia', icon: Palette, adminOnly: true },
        ],
    },
    {
        label: 'Plataforma',
        icon: Server,
        defaultOpen: false,
        items: [
            { to: '/users', label: 'Usuarios', icon: UserCog, superadminOnly: true },
            { to: '/system-settings', label: 'Parámetros del sistema', icon: Settings, superadminOnly: true },
        ],
    },
];
