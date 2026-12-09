import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { queryClient } from './lib/query-client'
import { QUERY_CACHE_BUSTER, queryPersister } from './lib/query-persister'
import { PERSISTED_QUERY_ROOTS, QUERY_CACHE_MAX_AGE } from './lib/offline'
import { registerSchedulingMutationDefaults } from './features/tms/scheduling/api/mutations'
import { registerDriverMutationDefaults } from './features/tms/driver-portal/lib/driver-portal-mutations'
import { Spinner } from './components/ui/spinner'
import { routeTree } from './routeTree.gen'
import { installStaleChunkRecovery } from './lib/stale-chunk-recovery'
import './features/waste/register'
import './features/integrations/register'
import './index.css'

installStaleChunkRecovery()
registerSchedulingMutationDefaults(queryClient)
registerDriverMutationDefaults(queryClient)

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPendingMs: 150,
  defaultPendingMinMs: 300,
  defaultPendingComponent: () => (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-8">
      <Spinner className="size-6 text-muted-foreground" />
    </div>
  ),
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: queryPersister,
        maxAge: QUERY_CACHE_MAX_AGE,
        buster: QUERY_CACHE_BUSTER,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            query.state.status === 'success' &&
            typeof query.queryKey[0] === 'string' &&
            PERSISTED_QUERY_ROOTS.has(query.queryKey[0]),
          shouldDehydrateMutation: (mutation) => mutation.state.status === 'pending',
        },
      }}
      onSuccess={() => {
        void queryClient.resumePausedMutations()
      }}
    >
      <RouterProvider router={router} />
    </PersistQueryClientProvider>
  </StrictMode>,
)
