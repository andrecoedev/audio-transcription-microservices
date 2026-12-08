import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import MeetingDetail from './MeetingDetail'
import { audioService } from '../services/audioService'

vi.mock('../services/audioService', () => ({ audioService: {
  getMeeting: vi.fn(), getMeetingTranscript: vi.fn(), updateMeetingTitle: vi.fn(), renameMeetingSpeaker: vi.fn(), deleteMeeting: vi.fn(),
  getMeetingMinutes: vi.fn(), updateSegment: vi.fn(),
} }))
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }))
import toast from 'react-hot-toast'
vi.mock('../components/MeetingIntelligencePanel', () => ({ default: ({ initialTab }) => <div data-testid="intelligence-panel">{initialTab}</div> }))
vi.mock('../components/MeetingActionsPanel', () => ({ default: () => <div data-testid="actions-panel">Meeting tasks</div> }))
vi.mock('../components/MeetingMinutesPanel', () => ({ default: () => <div>Meeting minutes</div> }))

beforeEach(() => {
  vi.clearAllMocks()
  audioService.getMeeting.mockResolvedValue({ id: 7, transcription_id: 70, title: 'Product sync', created_at: '2026-10-01T12:00:00Z', duration_seconds: 120,
    status: 'completed', speakers: [{ id: 'SPEAKER_00', display_name: 'Ana' }] })
  audioService.getMeetingTranscript.mockResolvedValue({ segments: [
    { order: 0, speaker: 'SPEAKER_00', speaker_display_name: 'Ana', start: 1, end: 3, text: 'Decidir o lançamento.' },
    { order: 1, speaker: 'SPEAKER_01', speaker_display_name: 'Rui', start: 4, end: 6, text: 'Revisar métricas.' },
  ] })
})
const scrollToDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTo')
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.history.replaceState({}, '', '/')
  if (scrollToDescriptor) Object.defineProperty(HTMLElement.prototype, 'scrollTo', scrollToDescriptor)
  else delete HTMLElement.prototype.scrollTo
})

function renderMeeting() {
  return render(<MemoryRouter initialEntries={['/meetings/7']}><Routes>
    <Route path="/meetings/:id" element={<MeetingDetail />} />
  </Routes></MemoryRouter>)
}

it('searches existing transcript segments and switches the intelligence tab', async () => {
  renderMeeting()
  expect(await screen.findByText('Decidir o lançamento.')).toBeTruthy()
  expect(screen.getByText('Revisar métricas.')).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar na transcrição' }), { target: { value: 'métricas' } })
  expect(screen.queryByText('Decidir o lançamento.')).toBeNull()
  expect(screen.getByText('Revisar métricas.')).toBeTruthy()
  expect(screen.getByText('1 trecho de 2 trechos')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: 'Decisões' }))
  expect(screen.getByTestId('intelligence-panel').textContent).toBe('decisions')
  expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe('meeting-tab-decisions')
})

it('offers a retry when the meeting cannot be loaded', async () => {
  audioService.getMeeting.mockRejectedValueOnce(new Error('network unavailable'))
  renderMeeting()
  expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar esta reunião.')
  fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  expect(await screen.findByText('Decidir o lançamento.')).toBeTruthy()
})

it('identifies no speech only for a completed empty transcript', async () => {
  audioService.getMeetingTranscript.mockResolvedValueOnce({ segments: [] })
  renderMeeting()
  expect(await screen.findByText('Nenhuma fala foi identificada neste áudio.')).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar na transcrição' }), { target: { value: 'fala' } })
  expect(screen.getByText('Nenhum trecho corresponde à busca.')).toBeTruthy()
  expect(screen.queryByText('Nenhuma fala foi identificada neste áudio.')).toBeNull()
})

it('does not infer silence while processing is incomplete', async () => {
  audioService.getMeeting.mockResolvedValueOnce({ id: 7, title: 'Em processamento', status: 'processing', speakers: [] })
  audioService.getMeetingTranscript.mockResolvedValueOnce({ segments: [] })
  renderMeeting()
  expect(await screen.findByText('Nenhum trecho disponível nesta transcrição.')).toBeTruthy()
  expect(screen.queryByText('Nenhuma fala foi identificada neste áudio.')).toBeNull()
})

it('supports roving keyboard navigation across workspace tabs', async () => {
  renderMeeting()
  const summary = await screen.findByRole('tab', { name: 'Resumo' })
  const topics = screen.getByRole('tab', { name: 'Tópicos' })
  expect(summary.tabIndex).toBe(0)
  expect(topics.tabIndex).toBe(-1)
  fireEvent.keyDown(summary, { key: 'ArrowRight' })
  await waitFor(() => expect(document.activeElement).toBe(topics))
  expect(topics.getAttribute('aria-selected')).toBe('true')
  expect(topics.tabIndex).toBe(0)
  expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(topics.id)
  fireEvent.keyDown(topics, { key: 'End' })
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Perguntas' })))
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Perguntas' }), { key: 'Home' })
  await waitFor(() => expect(document.activeElement).toBe(summary))
})

it('keeps a long transcript in a bounded scroll region', async () => {
  audioService.getMeetingTranscript.mockResolvedValueOnce({ segments: Array.from({ length: 500 }, (_, order) => ({
    order, speaker: 'SPEAKER_00', speaker_display_name: 'Ana', start: order, end: order + 1, text: `Segmento ${order}`,
  })) })
  renderMeeting()
  expect(await screen.findByText('Segmento 499')).toBeTruthy()
  const transcript = screen.getByLabelText('Trechos da transcrição')
  expect(transcript.tabIndex).toBe(0)
  expect(transcript.contains(screen.getByText('Segmento 499'))).toBe(true)
})

it('scrolls to an evidence segment after opening the meeting from its hash', async () => {
  const scrollTo = vi.fn()
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo })
  window.history.replaceState({}, '', '/meetings/7#segment-1')
  renderMeeting()
  expect(await screen.findByText('Revisar métricas.')).toBeTruthy()
  await waitFor(() => expect(scrollTo).toHaveBeenCalledOnce())
  expect(document.activeElement?.id).toBe('segment-1')
  expect(document.activeElement?.dataset.evidence).toBe('true')
})

it('allows maximum-length unbroken meeting titles to wrap', async () => {
  const longTitle = 'm'.repeat(255)
  audioService.getMeeting.mockResolvedValueOnce({ id: 7, title: longTitle, created_at: '2026-10-01T12:00:00Z', speakers: [] })
  renderMeeting()
  const heading = await screen.findByRole('heading', { name: longTitle, level: 1 })
  expect(heading.className).toContain('break-words')
})

it('keeps title and speaker rename controls connected to the existing APIs', async () => {
  audioService.getMeeting.mockResolvedValueOnce({ id: 7, transcription_id: 70, title: 'Título definido pela pessoa', original_filename: `${'d'.repeat(32)}.wav`, created_at: '2026-10-01T12:00:00Z', duration_seconds: 120,
    status: 'completed', speakers: [{ id: 'SPEAKER_00', display_name: 'Ana' }] })
  renderMeeting()
  await screen.findByText('Decidir o lançamento.')
  expect(screen.getByRole('heading', { name: 'Título definido pela pessoa', level: 1 })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Abrir transcrição' }).getAttribute('href')).toBe('/transcriptions/70')
  fireEvent.click(screen.getByRole('button', { name: 'Editar título' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Título da reunião' }), { target: { value: 'Product planning' } })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar título' }))
  expect(audioService.updateMeetingTitle).toHaveBeenCalledWith('7', 'Product planning')
  fireEvent.click(screen.getByText('Falantes'))
  fireEvent.change(screen.getByLabelText('Nome de SPEAKER_00'), { target: { value: 'Ana Silva' } })
  fireEvent.click(screen.getByRole('button', { name: 'Renomear' }))
  expect(audioService.renameMeetingSpeaker).toHaveBeenCalledWith('7', 'SPEAKER_00', 'Ana Silva')
})

function mockEditableTranscript() {
  audioService.getMeeting.mockResolvedValue({ id: 7, title: 'Product sync', created_at: '2026-10-01T12:00:00Z', duration_seconds: 120,
    status: 'completed', speakers: [{ id: 'SPEAKER_00', display_name: 'Ana' }, { id: 'SPEAKER_01', display_name: 'Rui' }] })
  audioService.getMeetingTranscript.mockResolvedValue({ segments: [
    { index: 10, order: 0, speaker: 'SPEAKER_00', speaker_display_name: 'Ana', start: 1, end: 3, text: 'Decidir o lançamento.' },
    { index: 11, order: 1, speaker: 'SPEAKER_01', speaker_display_name: 'Rui', start: 4, end: 6, text: 'Revisar métricas.' },
  ] })
}

it('edits segment text and speaker and marks it as edited', async () => {
  mockEditableTranscript()
  audioService.updateSegment.mockResolvedValue({ index: 10, order: 0, speaker: 'SPEAKER_01', speaker_display_name: 'Rui', start: 1, end: 3,
    text: 'Adiar o lançamento.', edited: true, original_text: 'Decidir o lançamento.', original_speaker: 'SPEAKER_00' })
  renderMeeting()
  await screen.findByText('Decidir o lançamento.')
  fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0])
  fireEvent.change(screen.getByRole('textbox', { name: 'Texto do trecho' }), { target: { value: 'Adiar o lançamento.' } })
  fireEvent.change(screen.getByRole('combobox', { name: 'Falante' }), { target: { value: 'SPEAKER_01' } })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
  await waitFor(() => expect(audioService.updateSegment).toHaveBeenCalledWith('7', 10, { text: 'Adiar o lançamento.', speaker: 'SPEAKER_01' }))
  expect(await screen.findByText('Adiar o lançamento.')).toBeTruthy()
  expect(screen.queryByRole('textbox', { name: 'Texto do trecho' })).toBeNull()
  expect(screen.getByText('editado')).toBeTruthy()
  expect(screen.getByText('ver original')).toBeTruthy()
})

it('sends only the changed fields and blocks saving blank text', async () => {
  mockEditableTranscript()
  audioService.updateSegment.mockResolvedValue({ index: 11, order: 1, speaker: 'SPEAKER_01', text: 'Revisar tudo.', edited: true })
  renderMeeting()
  await screen.findByText('Revisar métricas.')
  fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[1])
  const textbox = screen.getByRole('textbox', { name: 'Texto do trecho' })
  fireEvent.change(textbox, { target: { value: '   ' } })
  expect(screen.getByRole('button', { name: 'Salvar' }).disabled).toBe(true)
  fireEvent.change(textbox, { target: { value: 'Revisar tudo.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
  await waitFor(() => expect(audioService.updateSegment).toHaveBeenCalledWith('7', 11, { text: 'Revisar tudo.' }))
})

it('shows an alert and keeps the editor open when saving a segment fails', async () => {
  mockEditableTranscript()
  audioService.updateSegment.mockRejectedValue(new Error('boom'))
  renderMeeting()
  await screen.findByText('Decidir o lançamento.')
  fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0])
  fireEvent.change(screen.getByRole('textbox', { name: 'Texto do trecho' }), { target: { value: 'Novo texto' } })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível salvar o trecho')
  expect(screen.getByRole('textbox', { name: 'Texto do trecho' }).value).toBe('Novo texto')
  expect(screen.getByRole('button', { name: 'Salvar' }).disabled).toBe(false)
})

it('cancels segment editing with the button or Escape and restores the original text', async () => {
  mockEditableTranscript()
  renderMeeting()
  await screen.findByText('Decidir o lançamento.')
  fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0])
  fireEvent.change(screen.getByRole('textbox', { name: 'Texto do trecho' }), { target: { value: 'Rascunho' } })
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(screen.getByText('Decidir o lançamento.')).toBeTruthy()
  fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0])
  expect(screen.getByRole('textbox', { name: 'Texto do trecho' }).value).toBe('Decidir o lançamento.')
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Texto do trecho' }), { key: 'Escape' })
  expect(screen.queryByRole('textbox', { name: 'Texto do trecho' })).toBeNull()
  expect(audioService.updateSegment).not.toHaveBeenCalled()
})

it('reports pending file cleanup after deleting a meeting', async () => {
  audioService.deleteMeeting.mockResolvedValue({ cleanup_pending: true })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderMeeting()

  fireEvent.click(await screen.findByRole('button', { name: 'Excluir reunião' }))

  await waitFor(() => expect(toast.success).toHaveBeenCalledWith(
    'Reunião excluída. A remoção dos arquivos está pendente e será tentada novamente.',
  ))
})

it('keeps the existing success message when file cleanup is complete', async () => {
  audioService.deleteMeeting.mockResolvedValue({ cleanup_pending: false })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderMeeting()

  fireEvent.click(await screen.findByRole('button', { name: 'Excluir reunião' }))

  await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Reunião excluída'))
})

it('does not request deletion when the confirmation is canceled', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(false)
  renderMeeting()

  fireEvent.click(await screen.findByRole('button', { name: 'Excluir reunião' }))

  expect(audioService.deleteMeeting).not.toHaveBeenCalled()
  expect(toast.success).not.toHaveBeenCalled()
})
