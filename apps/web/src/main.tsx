import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { queryClient } from './lib/query-client'
import { queryPersister } from './lib/query-persister'
import { PERSISTED_QUERY_ROOTS, QUERY_CACHE_MAX_AGE } from './lib/offline'
import { registerSchedulingMutationDefaults } from './features/scheduling/api/mutations'
import { Spinner } from './components/ui/spinner'
import { routeTree } from './routeTree.gen'
import './index.css'

registerSchedulingMutationDefaults(queryClient)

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
        buster: import.meta.env.VITE_APP_VERSION,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            query.state.status === 'success' &&
            typeof query.queryKey[0] === 'string' &&
            PERSISTED_QUERY_ROOTS.has(query.queryKey[0]),
        },
      }}
      onSuccess={() => {
        void queryClient.resumePausedMutations()
      }}
    >
      <RouterProvider router={router} />
      {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
    </PersistQueryClientProvider>
  </StrictMode>,
)
