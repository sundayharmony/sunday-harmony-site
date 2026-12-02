import ProspectFile from '@/components/admin/ProspectFile'

export const dynamic = 'force-dynamic'

export default async function ProspectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  // Keyed so moving to the next lead starts with a clean form.
  return <ProspectFile key={id} id={id} />
}
