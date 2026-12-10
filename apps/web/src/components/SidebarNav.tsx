import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Search, type LucideIcon } from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./ui/command";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "./ui/sidebar";

export type SidebarNavLink = {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
};
export type SidebarNavGroup = { label: string; items: SidebarNavLink[] };

function isActivePath(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`);
}

function NavItem({
  link,
  pathname,
}: {
  link: SidebarNavLink;
  pathname: string;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={isActivePath(pathname, link.to)}
        tooltip={link.label}
      >
        <Link to={link.to} onClick={() => isMobile && setOpenMobile(false)}>
          <link.icon />
          <span>{link.label}</span>
        </Link>
      </SidebarMenuButton>
      {!!link.badge && (
        <SidebarMenuBadge className="rounded-full bg-primary px-1.5 text-primary-foreground">
          {link.badge}
        </SidebarMenuBadge>
      )}
    </SidebarMenuItem>
  );
}

export function SidebarSearch({
  groups,
  pinned,
}: {
  groups: SidebarNavGroup[];
  pinned: SidebarNavLink[];
}) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebar();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function go(to: string) {
    setOpen(false);
    if (isMobile) setOpenMobile(false);
    void navigate({ to });
  }

  const sections = [{ label: "Accesos", items: pinned }, ...groups].filter(
    (group) => group.items.length > 0,
  );

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            tooltip="Buscar (Ctrl K)"
            onClick={() => setOpen(true)}
            className="border border-sidebar-border bg-transparent text-muted-foreground shadow-none hover:bg-background/60 hover:text-sidebar-foreground"
          >
            <Search />
            <span>Buscar…</span>
            <kbd className="ml-auto rounded border border-current/25 px-1.5 font-sans text-[10px] font-medium opacity-70 group-data-[collapsible=icon]:hidden">
              Ctrl K
            </kbd>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Buscar página"
        description="Escribe el nombre de la página a la que quieres ir"
      >
        <Command>
          <CommandInput placeholder="Buscar página…" />
          <CommandList>
            <CommandEmpty>Sin resultados.</CommandEmpty>
            {sections.map((section) => (
              <CommandGroup key={section.label} heading={section.label}>
                {section.items.map((link) => (
                  <CommandItem
                    key={link.to}
                    value={`${link.label} ${section.label}`}
                    onSelect={() => go(link.to)}
                  >
                    <link.icon />
                    <span>{link.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}

export function SidebarNav({
  groups,
  pinned,
  pathname,
}: {
  groups: SidebarNavGroup[];
  pinned: SidebarNavLink[];
  pathname: string;
}) {
  return (
    <>
      {pinned.length > 0 && (
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {pinned.map((link) => (
                <NavItem key={link.to} link={link} pathname={pathname} />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      )}
      {groups
        .filter((group) => group.items.length > 0)
        .map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((link) => (
                  <NavItem key={link.to} link={link} pathname={pathname} />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
    </>
  );
}
