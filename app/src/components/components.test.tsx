import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Message } from '../chat';
import type { ChunkRecord, DocRecord } from '../lib/store';
import Answer from './Answer';
import ChunkViewer from './ChunkViewer';

const docs: DocRecord[] = [{ id: 'd', title: 'Candle lecture', kind: 'pdf', pages: 9, chunkCount: 19, chars: 1, addedAt: 0 }];
vi.mock('../library', () => ({ useLibrary: () => ({ docs }) }));

const chunk = (index: number, page: number, text: string): ChunkRecord => ({ id: `d:${index}`, docId: 'd', index, text, page, pageEnd: page, heading: null, vector: new Float32Array() });
const sources = [chunk(3, 4, 'The ascending current of air keeps the edge cool.'), chunk(5, 5, 'Capillary attraction lifts the fuel.')];

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});

describe('Answer', () => {
  const message: Message = { id: 'm', role: 'assistant', mode: 'qa', status: 'done', sources, text: 'The edge stays **cool** [1]. Fuel rises by capillarity [2][9].' };

  it('renders Markdown with clickable citations that open the right chunk', () => {
    const onCite = vi.fn();
    render(<Answer message={message} onCite={onCite} />);
    expect(screen.getByText('cool').tagName).toBe('STRONG');
    const cites = screen.getAllByTestId('citation');
    expect(cites.map((c) => c.textContent)).toEqual(['1', '2']);
    expect(cites[0]).toHaveAccessibleName('Source 1: Candle lecture, p. 4');
    fireEvent.click(cites[1]);
    expect(onCite).toHaveBeenCalledWith(sources[1], 2);
    // An out-of-range citation stays as plain text.
    expect(screen.getByTestId('answer')).toHaveTextContent('[9]');
    expect(screen.getByText(/2 cited of 2 retrieved/)).toBeInTheDocument();
  });

  it('copies the answer with its sources', async () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    render(<Answer message={message} onCite={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy answer' }));
    expect(writeText).toHaveBeenCalledWith(`${message.text}\n\nSources:\n[1] Candle lecture, p. 4\n[2] Candle lecture, p. 5`);
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('shows progress and errors', () => {
    const { rerender } = render(<Answer message={{ ...message, text: '', status: 'retrieving' }} onCite={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent('Searching your documents');
    rerender(<Answer message={{ ...message, text: '', status: 'streaming' }} onCite={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent('Found 2 passages');
    rerender(<Answer message={{ ...message, text: '', status: 'error', error: 'The free AI quota is used up for now.' }} onCite={() => {}} />);
    expect(screen.getByRole('alert')).toHaveTextContent('quota');
  });
});

describe('ChunkViewer', () => {
  it('opens with the page highlighted and question terms marked, and closes', () => {
    const onClose = vi.fn();
    const { rerender } = render(<ChunkViewer chunk={sources[0]} n={1} terms={['edg', 'cool']} onClose={onClose} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('open');
    expect(screen.getByTestId('chunk-page')).toHaveTextContent('Page 4');
    expect(screen.getByText('Chunk 4 of 19')).toBeInTheDocument();
    // Stemmed terms mark the whole word, and no text is lost.
    expect([...screen.getByTestId('chunk-text').querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['edge', 'cool']);
    expect(screen.getByTestId('chunk-text')).toHaveTextContent(sources[0].text);
    fireEvent.click(screen.getByRole('button', { name: 'Close source' }));
    expect(onClose).toHaveBeenCalled();
    rerender(<ChunkViewer chunk={null} n={0} terms={[]} onClose={onClose} />);
    expect(dialog).not.toHaveAttribute('open');
  });
});
