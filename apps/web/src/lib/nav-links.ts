import {
  Users,
  Server,
  Sparkles,
  LandPlot,
  Map,
  Warehouse,
  Scale,
  Building,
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
  Truck,
  IdCard,
  Factory,
  Route as RouteIcon,
  CalendarDays,
  FileText,
  BarChart3,
  Mail,
  Store,
  Cog,
  Recycle,
  Container,
  Inbox,
  type LucideIcon,
} from "lucide-react";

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

export const PINNED_NAV_LINKS: NavLink[] = [
  {
    to: "/delivery-proposals",
    label: "Notificaciones",
    icon: Inbox,
    resource: "deliveryProposal",
  },
];

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "COMERCIAL",
    icon: Store,
    defaultOpen: true,
    items: [
      {
        to: "/waste-requests",
        label: "Solicitudes",
        icon: ClipboardList,
        resource: "wasteRequest",
      },
      {
        to: "/clients",
        label: "Clientes",
        icon: Building2,
        resource: "client",
      },
      { to: "/tariffs", label: "Tarifas", icon: Tag, resource: "tariff" },
    ],
  },
  {
    label: "RUTAS",
    icon: RouteIcon,
    defaultOpen: true,
    items: [
      {
        to: "/assistant",
        label: "Asistente IA",
        icon: Sparkles,
        superadminOnly: true,
      },
      {
        to: "/route-schedule",
        label: "Programación",
        icon: CalendarDays,
        resource: "fixedRoute",
      },
      {
        to: "/fixed-routes",
        label: "Rutas fijas",
        icon: RouteIcon,
        resource: "fixedRoute",
      },
      { to: "/vehicles", label: "Vehículos", icon: Truck, resource: "vehicle" },
      {
        to: "/drivers",
        label: "Conductores",
        icon: IdCard,
        resource: "driver",
      },
      {
        to: "/transportation-companies",
        label: "Empresas de transporte",
        icon: Factory,
        resource: "transportationCompany",
      },
      {
        to: "/forms",
        label: "Formularios",
        icon: FileText,
        resource: ["form", "formSubmission"],
      },
    ],
  },
  {
    label: "BÁSCULA",
    icon: Scale,
    defaultOpen: true,
    items: [
      {
        to: "/scales",
        label: "Básculas y pesaje",
        icon: Scale,
        resource: ["scale", "weighing"],
      },
    ],
  },
  {
    label: "ADMINISTRACIÓN",
    icon: Users,
    defaultOpen: true,
    items: [
      {
        to: "/my-company",
        label: "Mi empresa",
        icon: Building,
        adminOnly: true,
      },
      {
        to: "/members",
        label: "Miembros",
        icon: UserCircle,
        resource: "member",
      },
      { to: "/roles", label: "Roles", icon: ShieldCheck, resource: "ac" },
      {
        to: "/waste-types",
        label: "Residuos",
        icon: Recycle,
        resource: "wasteType",
      },
      {
        to: "/axle-configurations",
        label: "Configuración de ejes",
        icon: Container,
        resource: "axleConfiguration",
      },
      {
        to: "/reports",
        label: "Reportes",
        icon: BarChart3,
        resource: "reports",
      },
      {
        to: "/audit-log",
        label: "Auditoría",
        icon: History,
        resource: "auditLog",
      },
      {
        to: "/notifications",
        label: "Correos enviados",
        icon: Mail,
        resource: "notification",
      },
    ],
  },
  {
    label: "PLATAFORMA",
    icon: Server,
    defaultOpen: false,
    items: [
      {
        to: "/companies",
        label: "Empresas",
        icon: Building,
        superadminOnly: true,
      },
      { to: "/users", label: "Usuarios", icon: UserCog, superadminOnly: true },
      {
        to: "/system-settings",
        label: "Parámetros del sistema",
        icon: Settings,
        superadminOnly: true,
      },
    ],
  },
  {
    label: "CONFIGURACIONES",
    icon: Cog,
    defaultOpen: true,
    items: [
      {
        to: "/disposal-sites",
        label: "Celdas de disposición",
        icon: Warehouse,
        resource: "disposalSite",
      },
      { to: "/areas", label: "Áreas", icon: LandPlot, resource: "area" },
      { to: "/zones", label: "Zonas", icon: Map, resource: "zone" },
      {
        to: "/parameters",
        label: "Parámetros",
        icon: SlidersHorizontal,
        resource: "parameter",
      },
      {
        to: "/treatments",
        label: "Tratamientos",
        icon: Beaker,
        resource: "treatment",
      },
    ],
  },
];
