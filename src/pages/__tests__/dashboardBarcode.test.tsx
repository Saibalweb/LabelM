import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Dashboard } from '@/pages/dashboard'
import authReducer from '@/store/slices/authSlice'
import draftReducer, { emptyDraft } from '@/store/slices/draftSlice'
import type { Label } from '@/lib/types'

const hooks = vi.hoisted(() => ({
  useCustomersQuery: vi.fn(),
  useLabelCountsByCustomerQuery: vi.fn(),
  useLabelsQuery: vi.fn(),
  useLabelStatsQuery: vi.fn(),
  useUpdateLabel: vi.fn(),
  useDeleteLabel: vi.fn(),
  useBulkMarkPrinted: vi.fn(),
  useCompanyProfileQuery: vi.fn(),
  useAppSettingsQuery: vi.fn(),
}))

const labels = vi.hoisted(() => ({
  getBySlNo: vi.fn(),
  listAll: vi.fn(),
}))

vi.mock('@/hooks/queries', () => ({
  useCustomersQuery: hooks.useCustomersQuery,
  useLabelCountsByCustomerQuery: hooks.useLabelCountsByCustomerQuery,
  useLabelsQuery: hooks.useLabelsQuery,
  useLabelStatsQuery: hooks.useLabelStatsQuery,
  useUpdateLabel: hooks.useUpdateLabel,
  useDeleteLabel: hooks.useDeleteLabel,
  useBulkMarkPrinted: hooks.useBulkMarkPrinted,
  useCompanyProfileQuery: hooks.useCompanyProfileQuery,
  useAppSettingsQuery: hooks.useAppSettingsQuery,
}))

vi.mock('@/services/labels', () => ({ labelService: labels }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const foundLabel: Label = {
  id: 42,
  slNo: 'LBL-0042',
  customerId: 7,
  customerName: 'Acme Trading',
  date: '2026-09-20',
  weight: 10,
  rate: 100,
  amount: 1000,
  status: 'draft',
  invoiceId: null,
  createdAt: '2026-09-20T10:30:00Z',
}

function renderDashboard() {
  const store = configureStore({
    reducer: { auth: authReducer, draft: draftReducer },
    preloadedState: {
      auth: {
        session: null,
        profile: null,
        user: { id: 'u1', name: 'Saibal Kole', email: 's@c.com', role: 'owner' },
        status: 'authenticated',
        error: null,
        lastEmail: null,
        bootstrapped: true,
      } as never,
      draft: { draft: emptyDraft },
    },
  })

  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/preview/:id" element={<div>Preview page</div>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  hooks.useCustomersQuery.mockReturnValue({ data: [] })
  hooks.useLabelCountsByCustomerQuery.mockReturnValue({ data: [] })
  hooks.useLabelsQuery.mockReturnValue({
    data: { data: [], total: 0 },
    isPending: false,
    isFetching: false,
  })
  hooks.useLabelStatsQuery.mockReturnValue({
    data: {
      totalLabels: 0,
      totalWeight: 0,
      minWeight: 0,
      maxWeight: 0,
      minAmount: 0,
      maxAmount: 0,
      printQueue: 0,
    },
  })
  hooks.useUpdateLabel.mockReturnValue({ mutate: vi.fn(), mutateAsync: vi.fn() })
  hooks.useDeleteLabel.mockReturnValue({ mutate: vi.fn(), mutateAsync: vi.fn() })
  hooks.useBulkMarkPrinted.mockReturnValue({ mutate: vi.fn(), mutateAsync: vi.fn() })
  hooks.useCompanyProfileQuery.mockReturnValue({ data: null })
  hooks.useAppSettingsQuery.mockReturnValue({ data: undefined })
})

describe('Dashboard serial search', () => {
  it('opens the matching label when Enter is pressed in the search field', async () => {
    labels.getBySlNo.mockResolvedValue(foundLabel)
    const user = userEvent.setup()
    renderDashboard()

    const search = screen.getByPlaceholderText('Search customer or SL No..')
    await user.type(search, 'LBL-0042{Enter}')

    expect(labels.getBySlNo).toHaveBeenCalledWith('LBL-0042')
    expect(await screen.findByText('Preview page')).toBeInTheDocument()
  })

  it('keeps the normal filtered search when no exact serial matches', async () => {
    labels.getBySlNo.mockResolvedValue(null)
    const user = userEvent.setup()
    renderDashboard()

    const search = screen.getByPlaceholderText('Search customer or SL No..')
    await user.type(search, 'LBL-9999{Enter}')

    expect(labels.getBySlNo).toHaveBeenCalledWith('LBL-9999')
    expect(screen.getByRole('heading', { name: 'Recent Labels' })).toBeInTheDocument()
  })
})
