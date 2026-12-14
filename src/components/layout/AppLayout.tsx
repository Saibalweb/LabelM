import { Outlet, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { SideNav } from '@/components/layout/SideNav'
import { BottomNav } from '@/components/layout/BottomNav'
import { useBarcodeScanner } from '@/hooks/useBarcodeScanner'
import { labelService } from '@/services/labels'

export function AppLayout() {
  const navigate = useNavigate()

  useBarcodeScanner(async (value) => {
    try {
      const label = await labelService.getBySlNo(value)
      if (label) {
        navigate(`/preview/${label.id}`)
        return
      }
      toast.error(`No label found for barcode ${value}`)
    } catch {
      toast.error('Could not look up barcode.')
    }
  })

  return (
    <div className="h-screen overflow-hidden bg-background">
      <SideNav />
      <div className="flex h-full flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:ml-64 md:pb-0">
        <Outlet />
      </div>
      <BottomNav />
    </div>
  )
}