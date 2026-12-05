import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider'
import { Toaster } from 'react-hot-toast'
import { ConfirmProvider } from '../components/ui/ConfirmDialog.jsx'
import { AuthProvider } from '../features/auth/context/AuthContext.jsx'
import { createMutationCache } from '../lib/mutationFeedback.js'
import { showErrorToast } from '../lib/toast.js'
import 'dayjs/locale/id'

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    // An archived answer (410) from a query that shows it itself is not a toast.
    onError: (error, query) => {
      if (error?.status === 410 && query.meta?.handlesArchived) return
      showErrorToast(error)
    },
  }),
  mutationCache: createMutationCache(),
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      retry: false,
      staleTime: 1000 * 60 * 2,
    },
  },
})

export function AppProviders({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="id">
        <AuthProvider>
          <ConfirmProvider>{children}</ConfirmProvider>
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,
              style: {
                border: '1px solid var(--mws-line)',
                borderRadius: '16px',
                color: 'var(--mws-charcoal)',
                fontSize: '14px',
                maxWidth: '420px',
                padding: '12px 14px',
              },
              error: {
                iconTheme: {
                  primary: 'var(--mws-rose)',
                  secondary: '#fff',
                },
              },
              success: {
                iconTheme: {
                  primary: 'var(--mws-sage)',
                  secondary: '#fff',
                },
              },
            }}
          />
        </AuthProvider>
      </LocalizationProvider>
    </QueryClientProvider>
  )
}
