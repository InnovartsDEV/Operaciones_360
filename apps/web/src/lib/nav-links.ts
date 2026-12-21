import {
  Workflow,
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
  Truck,
  IdCard,
  Factory,
  Route as RouteIcon,
  CalendarDays,
  FileText,
  BarChart3,
  Mail,
  Recycle,
  Container,
  Inbox,
  MapPin,
  Package,
  type LucideIcon,
} from "lucide-react";

export type NavLink = {
  to: string;
  label: string;
  icon: LucideIcon;
  withoutWaste?: { label: string; icon: LucideIcon };
  resource?: string | string[];
  action?: string;
  superadminOnly?: boolean;
  superadminOrResource?: boolean;
  adminOnly?: boolean;
};

export type NavGroup = {
  label: string;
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
    label: "Comercial",
    items: [
      { to: "/orders", label: "Solicitudes", icon: ClipboardList, resource: "wasteRequest" },
      { to: "/clients", label: "Clientes", icon: Building2, resource: "client" },
      { to: "/tariffs", label: "Tarifas", icon: Tag, resource: "tariff" },
    ],
  },
  {
    label: "Logística",
    items: [
      { to: "/route-schedule", label: "Programación", icon: CalendarDays, resource: "fixedRoute" },
      { to: "/fixed-routes", label: "Rutas fijas", icon: RouteIcon, resource: "fixedRoute" },
      { to: "/vehicles", label: "Vehículos", icon: Truck, resource: "vehicle" },
      { to: "/drivers", label: "Conductores", icon: IdCard, resource: "driver" },
      { to: "/transportation-companies", label: "Empresas de transporte", icon: Factory, resource: "transportationCompany" },
      { to: "/forms", label: "Formularios", icon: FileText, resource: ["form", "formSubmission"] },
    ],
  },
  {
    label: "Báscula",
    items: [
      { to: "/scales", label: "Básculas y pesaje", icon: Scale, resource: ["scale", "weighing"] },
    ],
  },
  {
    label: "Catálogos",
    items: [
      { to: "/items", label: "Residuos", icon: Recycle, withoutWaste: { label: "Productos", icon: Package }, resource: "wasteType" },
      { to: "/treatments", label: "Tratamientos", icon: Beaker, resource: "treatment" },
      { to: "/disposal-sites", label: "Celdas de disposición", icon: Warehouse, withoutWaste: { label: "Lugares", icon: MapPin }, resource: "disposalSite" },
      { to: "/axle-configurations", label: "Configuración de ejes", icon: Container, resource: "axleConfiguration" },
      { to: "/areas", label: "Áreas", icon: LandPlot, resource: "area" },
      { to: "/zones", label: "Zonas", icon: Map, resource: "zone" },
      { to: "/parameters", label: "Parámetros", icon: SlidersHorizontal, resource: "parameter" },
    ],
  },
  {
    label: "Administración",
    items: [
      { to: "/members", label: "Miembros", icon: UserCircle, resource: "member" },
      { to: "/roles", label: "Roles", icon: ShieldCheck, resource: "role", action: "read" },
      { to: "/organization-settings", label: "Ajustes de la empresa", icon: SlidersHorizontal, resource: "organizationSettings" },
      { to: "/reports", label: "Reportes", icon: BarChart3, resource: "reports" },
      { to: "/audit-log", label: "Auditoría", icon: History, resource: "auditLog" },
      { to: "/notifications", label: "Correos enviados", icon: Mail, resource: "notification" },
    ],
  },
  {
    label: "Plataforma",
    items: [
      { to: "/workflows", label: "Flujos de solicitudes", icon: Workflow, resource: "workflow", superadminOrResource: true },
      { to: "/users", label: "Usuarios", icon: UserCog, superadminOnly: true },
      { to: "/system-settings", label: "Parámetros del sistema", icon: Settings, adminOnly: true },
      { to: "/assistant", label: "Asistente IA", icon: Sparkles, superadminOnly: true },
    ],
  },
];
