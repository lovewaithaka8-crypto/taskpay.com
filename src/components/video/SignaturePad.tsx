import React, { useEffect, useRef, useState } from 'react';
import { PenTool, RotateCcw, Type } from 'lucide-react';
import { VIDEO_SIGNATURE_STATEMENT } from '../../lib/communityTypes';
import { inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../UIPrimitives';

export interface SignaturePayload {
  signatureMethod: 'drawn' | 'typed';
  signatureDataUrl?: string;
  typedFullName?: string;
  statementConfirmed: true;
  confirmationStatement: string;
}

interface SignaturePadProps {
  defaultFullName?: string;
  allowTypedSignature?: boolean;
  submitting?: boolean;
  onSubmit: (payload: SignaturePayload) => void | Promise<void>;
  onCancel?: () => void;
}

export function SignaturePad({
  defaultFullName = '',
  allowTypedSignature = true,
  submitting = false,
  onSubmit,
  onCancel,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [method, setMethod] = useState<'drawn' | 'typed'>('drawn');
  const [hasStroke, setHasStroke] = useState(false);
  const [typedFullName, setTypedFullName] = useState(defaultFullName);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || method !== 'drawn') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#070E1A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#00D98B';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, [method]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = getCoords(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!hasStroke) setHasStroke(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#070E1A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
    setError('');
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!confirmed) {
      setError('You must confirm the declaration statement before submitting your signature.');
      return;
    }

    if (method === 'drawn') {
      if (!hasStroke || !canvasRef.current) {
        setError('Please draw your signature inside the box above.');
        return;
      }
      const dataUrl = canvasRef.current.toDataURL('image/png', 0.85);
      if (dataUrl.length > 150_000) {
        setError('Signature image is too large. Please clear and draw a simpler signature.');
        return;
      }
      await onSubmit({
        signatureMethod: 'drawn',
        signatureDataUrl: dataUrl,
        ...(typedFullName.trim() ? { typedFullName: typedFullName.trim().slice(0, 120) } : {}),
        statementConfirmed: true,
        confirmationStatement: VIDEO_SIGNATURE_STATEMENT,
      });
    } else {
      if (typedFullName.trim().length < 3) {
        setError('Please type your full legal name (at least 3 characters).');
        return;
      }
      await onSubmit({
        signatureMethod: 'typed',
        typedFullName: typedFullName.trim().slice(0, 120),
        statementConfirmed: true,
        confirmationStatement: VIDEO_SIGNATURE_STATEMENT,
      });
    }
  };

  return (
    <form onSubmit={handleConfirm} className="space-y-5">
      {allowTypedSignature && (
        <div className="inline-flex rounded-xl bg-[#070E1A] border border-white/[0.08] p-1 gap-1">
          <button
            type="button"
            onClick={() => {
              setMethod('drawn');
              setError('');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              method === 'drawn' ? 'bg-[#00D98B] text-[#050A12]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            Draw Signature
          </button>
          <button
            type="button"
            onClick={() => {
              setMethod('typed');
              setError('');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              method === 'typed' ? 'bg-[#00D98B] text-[#050A12]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            Type Full Legal Name
          </button>
        </div>
      )}

      {method === 'drawn' ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className={labelClass}>Draw your signature (mouse or touch)</label>
            <button
              type="button"
              onClick={clearCanvas}
              className="text-xs text-[#38BDF8] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Clear
            </button>
          </div>
          <div className="rounded-xl border border-white/[0.15] overflow-hidden bg-[#070E1A]">
            <canvas
              ref={canvasRef}
              width={600}
              height={180}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="w-full h-[160px] touch-none cursor-crosshair block"
            />
          </div>
          <p className="text-[11px] text-[#64748B]">
            Your electronic signature is permanently locked once submitted and cannot be altered or deleted.
          </p>
        </div>
      ) : (
        <div>
          <label className={labelClass}>Full legal name</label>
          <input
            value={typedFullName}
            onChange={(e) => setTypedFullName(e.target.value)}
            placeholder="Type your exact full legal name"
            className={inputClass}
            required
          />
          {typedFullName.trim().length >= 3 && (
            <div className="mt-3 rounded-xl bg-[#070E1A] border border-white/[0.12] px-5 py-4">
              <p className="text-[10px] uppercase tracking-wider text-[#64748B] mb-1">Signature Preview</p>
              <p className="font-serif italic text-2xl text-[#00D98B]">{typedFullName.trim()}</p>
            </div>
          )}
        </div>
      )}

      <label className="flex items-start gap-3 rounded-xl bg-[#080F1B] border border-white/[0.09] p-4 text-xs text-[#CBD5E1] cursor-pointer">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="mt-0.5 accent-[#00D98B] shrink-0"
        />
        <span className="leading-relaxed">
          &ldquo;{VIDEO_SIGNATURE_STATEMENT}&rdquo;
        </span>
      </label>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="flex items-center justify-end gap-3">
        {onCancel && (
          <button type="button" onClick={onCancel} className={secondaryBtnClass} disabled={submitting}>
            Cancel
          </button>
        )}
        <button type="submit" disabled={submitting} className={primaryBtnClass}>
          {submitting ? 'Recording immutable signature...' : 'Sign & Confirm Completion'}
        </button>
      </div>
    </form>
  );
}
