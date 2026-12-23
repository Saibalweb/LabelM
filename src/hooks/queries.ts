import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { customerService } from '@/services/customers'
import { invoiceService } from '@/services/invoices'
import { labelService } from '@/services/labels'
import { pricesService } from '@/services/prices'
import { settingsService } from '@/services/settings'
import type {
  AppSettingsInput,
  CompanyProfileInput,
  CustomerFilters,
  CustomerInput,
  CustomerListParams,
  DueFilters,
  InvoiceFilters,
  InvoiceListParams,
  InvoicePaymentInput,
  Label,
  LabelFilters,
  LabelInput,
  LabelListParams,
} from '@/lib/types'

export const queryKeys = {
  customers: ['customers'] as const,
  labels: ['labels'] as const,
  invoices: ['invoices'] as const,
  settings: ['settings'] as const,
}

const LIST_STALE_TIME = 30_000

export function useCustomersQuery() {
  return useQuery({
    queryKey: queryKeys.customers,
    queryFn: () => customerService.list(),
    staleTime: LIST_STALE_TIME,
  })
}

export function useCustomerQuery(id: number | undefined) {
  return useQuery({
    queryKey: [...queryKeys.customers, 'detail', id],
    queryFn: () => (id != null ? customerService.getById(id) : null),
    enabled: id != null,
    staleTime: LIST_STALE_TIME,
  })
}

export function useCustomerSearchQuery(query: string, limit = 25) {
  const trimmed = query.trim()
  return useQuery({
    queryKey: [...queryKeys.customers, 'search', trimmed.toLowerCase(), limit],
    queryFn: () => customerService.search(trimmed, limit),
    enabled: trimmed.length > 0,
    staleTime: LIST_STALE_TIME,
  })
}

export function useCustomerListQuery(filters: CustomerFilters = {}, params: CustomerListParams) {
  return useQuery({
    queryKey: [...queryKeys.customers, 'list', filters, params.page, params.pageSize],
    queryFn: () => customerService.listPage(filters, params),
    staleTime: LIST_STALE_TIME,
    placeholderData: keepPreviousData,
  })
}

export function useLabelQuery(id: number | undefined) {
  return useQuery({
    queryKey: [...queryKeys.labels, 'detail', id],
    queryFn: () => (id != null ? labelService.getById(id) : null),
    enabled: id != null,
    staleTime: LIST_STALE_TIME,
  })
}

export function useLabelsQuery(
  filters: LabelFilters = {},
  params: LabelListParams
) {
  return useQuery({
    queryKey: [
      ...queryKeys.labels,
      'list',
      filters,
      params.page,
      params.pageSize,
      params.sortBy,
    ],
    queryFn: () => labelService.list(filters, params),
    staleTime: LIST_STALE_TIME,
    placeholderData: keepPreviousData,
  })
}

export function useUnbilledLabelsQuery(
  opts: {
    from: string
    to: string
    customerId?: number | null
  },
  enabled = true
) {
  return useQuery({
    queryKey: [...queryKeys.labels, 'unbilled', opts.from, opts.to, opts.customerId],
    queryFn: () => labelService.listUnbilled(opts),
    enabled,
    staleTime: LIST_STALE_TIME,
  })
}

export function useLabelStatsQuery() {
  return useQuery({
    queryKey: [...queryKeys.labels, 'stats'],
    queryFn: () => labelService.stats(),
    staleTime: LIST_STALE_TIME,
  })
}

export function useLabelCountsByCustomerQuery() {
  return useQuery({
    queryKey: [...queryKeys.labels, 'counts'],
    queryFn: () => labelService.countsByCustomer(),
    staleTime: LIST_STALE_TIME,
  })
}

export function useAddCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CustomerInput) => customerService.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.customers }),
  })
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: Partial<CustomerInput> }) =>
      customerService.update(id, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.customers }),
  })
}

export function useDeleteCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => customerService.remove(id),
    onSuccess: () => invalidateCustomerHistoryData(queryClient),
  })
}

export function useDeletedCustomersQuery(enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.customers, 'deleted'],
    queryFn: () => customerService.listDeleted(),
    enabled,
    staleTime: LIST_STALE_TIME,
  })
}

export function useRestoreCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => customerService.restore(id),
    onSuccess: () => invalidateCustomerHistoryData(queryClient),
  })
}

function invalidateCustomerHistoryData(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: queryKeys.customers })
  queryClient.invalidateQueries({ queryKey: queryKeys.labels })
  queryClient.invalidateQueries({ queryKey: queryKeys.invoices })
}

export function useSetCustomerRate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ customerId, rate }: { customerId: number; rate: number }) =>
      pricesService.setRate(customerId, rate),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.customers }),
  })
}

export function useCreateLabel() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: LabelInput) => labelService.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.labels }),
  })
}

export function useUpdateLabel() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: Partial<Label> }) =>
      labelService.update(id, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.labels }),
  })
}

export function useDeleteLabel() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => labelService.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.labels }),
  })
}

export function useBulkMarkPrinted() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (ids: number[]) => labelService.markPrinted(ids),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.labels }),
  })
}

export function useCompanyProfileQuery() {
  return useQuery({
    queryKey: [...queryKeys.settings, 'company-profile'],
    queryFn: () => settingsService.getCompanyProfile(),
    staleTime: LIST_STALE_TIME,
  })
}

export function useUpdateCompanyProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CompanyProfileInput) => settingsService.updateCompanyProfile(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.settings }),
  })
}

export function useAppSettingsQuery() {
  return useQuery({
    queryKey: [...queryKeys.settings, 'app'],
    queryFn: () => settingsService.getAppSettings(),
    staleTime: LIST_STALE_TIME,
  })
}

export function useUpdateAppSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AppSettingsInput) => settingsService.updateAppSettings(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.settings }),
  })
}

export function useInvoicesQuery(filters: InvoiceFilters = {}) {
  return useQuery({
    queryKey: [...queryKeys.invoices, 'list', filters],
    queryFn: () => invoiceService.list(filters),
    staleTime: LIST_STALE_TIME,
    placeholderData: keepPreviousData,
  })
}

export function useDueInvoicesQuery(filters: DueFilters = {}) {
  return useQuery({
    queryKey: [...queryKeys.invoices, 'due', filters],
    queryFn: () => invoiceService.listDue(filters),
    staleTime: LIST_STALE_TIME,
    placeholderData: keepPreviousData,
  })
}

export function useInvoiceListQuery(
  filters: InvoiceFilters = {},
  params: InvoiceListParams
) {
  return useQuery({
    queryKey: [
      ...queryKeys.invoices,
      'list',
      filters,
      params.page,
      params.pageSize,
      params.sortBy,
    ],
    queryFn: () => invoiceService.listPage(filters, params),
    staleTime: LIST_STALE_TIME,
    placeholderData: keepPreviousData,
  })
}

export function useInvoiceQuery(id: number | undefined) {
  return useQuery({
    queryKey: [...queryKeys.invoices, 'detail', id],
    queryFn: () => (id != null ? invoiceService.getByIdWithSummary(id) : null),
    enabled: id != null,
    staleTime: 0,
  })
}

export function useCustomerInvoicesQuery(customerId: number | undefined) {
  return useQuery({
    queryKey: [...queryKeys.invoices, 'customer-account', customerId],
    queryFn: () =>
      customerId != null ? invoiceService.listByCustomer(customerId) : Promise.resolve([]),
    enabled: customerId != null,
    staleTime: 0,
  })
}

export function useInvoicePreviewQuery(
  from: string,
  to: string,
  enabled = true
) {
  return useQuery({
    queryKey: [...queryKeys.invoices, 'preview', from, to],
    queryFn: () => invoiceService.preview(from, to),
    enabled: enabled && !!from && !!to,
    staleTime: LIST_STALE_TIME,
  })
}

function invalidateInvoiceData(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: queryKeys.invoices })
  queryClient.invalidateQueries({ queryKey: queryKeys.labels })
}

export function useGenerateInvoice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      customerId,
      from,
      to,
      dueDate,
    }: {
      customerId: number
      from: string
      to: string
      dueDate: string
    }) => invoiceService.generate(customerId, from, to, dueDate),
    onSuccess: () => invalidateInvoiceData(queryClient),
  })
}

export function useBulkGenerateInvoices() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ from, to, dueDate }: { from: string; to: string; dueDate: string }) =>
      invoiceService.bulkGenerate(from, to, dueDate),
    onSuccess: () => invalidateInvoiceData(queryClient),
  })
}

export function useRecordPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      invoiceId,
      payment,
    }: {
      invoiceId: number
      payment: InvoicePaymentInput
    }) => invoiceService.recordPayment(invoiceId, payment),
    onSuccess: () => invalidateInvoiceData(queryClient),
  })
}

export function useRecordCustomerPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      customerId,
      payment,
    }: {
      customerId: number
      payment: InvoicePaymentInput
    }) => invoiceService.recordCustomerPayment(customerId, payment),
    onSuccess: () => invalidateInvoiceData(queryClient),
  })
}

export function useDeleteCustomerReceipt() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (receiptId: number) => invoiceService.deleteCustomerReceipt(receiptId),
    onSuccess: () => invalidateInvoiceData(queryClient),
  })
}

export function useUpdatePayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      invoiceId,
      paymentId,
      payment,
    }: {
      invoiceId: number
      paymentId: number
      payment: InvoicePaymentInput
    }) => invoiceService.updatePayment(invoiceId, paymentId, payment),
    onSuccess: () => invalidateInvoiceData(queryClient),
  })
}

export function useDeletePayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      invoiceId,
      paymentId,
    }: {
      invoiceId: number
      paymentId: number
    }) => invoiceService.deletePayment(invoiceId, paymentId),
    onSuccess: () => invalidateInvoiceData(queryClient),
  })
}