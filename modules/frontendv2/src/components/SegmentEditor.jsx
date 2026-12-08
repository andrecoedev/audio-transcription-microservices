import { useState } from 'react'
import Button from './Button'

export default function SegmentEditor({ segment, speakers, onSave, onCancel }) {
  const [text, setText] = useState(segment.text)
  const [speaker, setSpeaker] = useState(segment.speaker || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const options = speakers.map(item => ({ id: item.id, label: item.display_name || item.id }))
  if (segment.speaker && !options.some(option => option.id === segment.speaker)) {
    options.push({ id: segment.speaker, label: segment.speaker_display_name || segment.speaker })
  }
  const fieldId = `segment-edit-${segment.index}`

  const submit = async (event) => {
    event.preventDefault()
    const changes = {}
    if (text !== segment.text) changes.text = text
    if (speaker !== (segment.speaker || '')) changes.speaker = speaker
    if (Object.keys(changes).length === 0) { onCancel(); return }
    setSaving(true)
    setError('')
    try {
      await onSave(changes)
    } catch {
      setError('Não foi possível salvar o trecho. Tente novamente.')
      setSaving(false)
    }
  }

  return <form onSubmit={submit} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onCancel() } }} className="mt-1 space-y-2">
    <label htmlFor={`${fieldId}-speaker`} className="block text-xs text-gray-500">Falante</label>
    <select id={`${fieldId}-speaker`} value={speaker} onChange={event => setSpeaker(event.target.value)} disabled={saving}
      className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
      {options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
    </select>
    <label htmlFor={`${fieldId}-text`} className="block text-xs text-gray-500">Texto do trecho</label>
    <textarea id={`${fieldId}-text`} autoFocus rows={3} value={text} onChange={event => setText(event.target.value)} disabled={saving}
      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex gap-2">
      <Button type="submit" size="sm" disabled={saving || !text.trim()}>{saving ? 'Salvando...' : 'Salvar'}</Button>
      <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={saving}>Cancelar</Button>
    </div>
  </form>
}
