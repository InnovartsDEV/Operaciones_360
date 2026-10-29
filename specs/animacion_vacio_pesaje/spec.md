# Animación del estado vacío de pesaje (camión levantando polvo)

## Historia de usuario

Cuando la vista de pesaje no tiene viajes que mostrar, aparece un ícono `Truck` estático con un mensaje. Se quiere probar una animación de un camión avanzando hacia la derecha levantando polvo, para dar vida al estado vacío. Es un experimento: si el resultado no convence, se revierte.

## Contexto técnico (estado actual)

- `apps/web/src/components/WeighingTab.tsx` renderiza el estado vacío cuando `!isPending && !error && visibleTrips.length === 0`: un `div` centrado con `<Truck className="size-6 text-muted-foreground" aria-hidden="true" />` y un párrafo cuyo texto depende de `search.trim() || filters.status`.
- El estado vacío aparece tanto sin viajes como cuando búsqueda/estado no coinciden.
- `motion` (`motion/react`) es la librería de animación del proyecto; `useReducedMotion` ya se usa para respetar `prefers-reduced-motion` (ver `ParticleBackground.tsx`).
- Paleta "Blaze": usar tokens (`text-muted-foreground`, `bg-muted-foreground/…`), nunca colores fijos, para respetar modo claro/oscuro.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Efecto | Camión avanzando hacia la derecha levantando polvo |
| Estrategia de prueba | Experimento reversible: la animación vive en un componente nuevo y aislado |
| Rollback | Borrar el componente nuevo y restaurar `<Truck />` en `WeighingTab.tsx` |
| Commits | El usuario hace commit; se recomienda commitear antes el reorden de filtros para que el rollback sea limpio |

## Decisiones adicionales (a validar si no convienen)

- **Camión fijo, escenario en movimiento**: el camión no cruza el contenedor; se queda centrado con un rebote leve en `y` (~±1px, ~0.4s) y lo que se mueve es el polvo y una línea de suelo punteada corriendo hacia la izquierda, lo que da sensación de avance a la derecha.
- **Polvo**: 5 partículas circulares detrás del camión (a su izquierda, a la altura de las ruedas). Cada una en loop: `opacity` 0 → ~0.5 → 0, `scale` ~0.4 → ~1.6, desplazamiento hacia la izquierda y arriba. `delay`, `duration` y tamaño distintos por partícula para que no se vea sincronizado.
- **Color**: `bg-muted-foreground/30` con `blur-[1px]` leve.
- **Línea de suelo**: borde punteado bajo el camión, desplazándose hacia la izquierda en loop lineal.
- **Tamaño**: contenedor de ~160px de ancho y ~48px de alto, `overflow-hidden`, reemplazando el ícono `size-6`.
- **Mismo componente** para ambos casos de vacío (sin viajes y sin coincidencias). El texto del mensaje no cambia.
- **Solo `transform` y `opacity`** en las animaciones (nada de `width`/`top`).

## Alcance funcional

### 1. Componente `TruckDustAnimation`
- Archivo nuevo `apps/web/src/components/TruckDustAnimation.tsx`, sin props obligatorias (opcional `className`).
- Renderiza el camión (mismo `Truck` de lucide), las partículas de polvo y la línea de suelo.
- Todo el conjunto es decorativo: `aria-hidden="true"`.

### 2. Movimiento reducido
- Con `prefers-reduced-motion`, el componente muestra el camión estático, sin polvo ni línea animada (equivalente al ícono actual).

### 3. Integración
- En `WeighingTab.tsx`, el `<Truck className="size-6 …" />` del estado vacío se sustituye por `<TruckDustAnimation />`. El import de `Truck` se conserva solo si otro lugar del archivo lo usa.
- Sin cambios en el texto ni en la condición del estado vacío.

### 4. Rollback
- Revertir = restaurar el `<Truck />` original en `WeighingTab.tsx` y borrar `TruckDustAnimation.tsx`. No debe haber otros archivos tocados.

## Fuera de alcance
- Reutilizar la animación en otros estados vacíos (se evalúa si gusta).
- Filtros SVG (`feTurbulence`) o animación de las ruedas por separado.
- Cambios de copy, de layout de la barra de filtros o de la tabla.
- Sonido o interacciones al pasar el mouse.

## Criterios de aceptación
1. El estado vacío de pesaje muestra un camión con polvo saliendo por detrás y suelo en movimiento, con sensación de avance hacia la derecha.
2. Las partículas no se ven sincronizadas.
3. Funciona en modo claro y oscuro con tokens del tema.
4. Con `prefers-reduced-motion` activo, no hay movimiento.
5. El mensaje y su condición no cambian; aparece igual en vacío por filtros y por falta de viajes.
6. Sin desbordes horizontales en móvil.
7. El conjunto no es anunciado por lectores de pantalla.
8. El rollback toca solo `WeighingTab.tsx` (una línea + import) y el archivo nuevo.

## Archivos impactados
- `apps/web/src/components/TruckDustAnimation.tsx` (nuevo)
- `apps/web/src/components/WeighingTab.tsx` (reemplazo de un elemento en el estado vacío)

## Pruebas esperadas
- `pnpm --filter web exec tsc -b --noEmit` y eslint sobre los dos archivos.
- Revisión visual del usuario (sin automatizar navegador): claro/oscuro, móvil/escritorio, reduced-motion.
