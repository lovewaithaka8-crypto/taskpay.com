import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { AlertCircle, CheckCircle2, LifeBuoy, Paperclip } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import {
  ComplaintPlatformSettings,
  DEFAULT_COMPLAINT_CATEGORIES,
} from '../../lib/communityTypes';
import { generateReference } from '../../lib/videoAssessmentUtils';
import { uploadComplaintAttachment } from '../../lib/storageService';
import { logComplaintActivity } from '../../lib/communityService';
import { createNotification } from '../../lib/firestoreService';
import { makeId } from '../../lib/validators';
import { Modal, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../UIPrimitives';

export function ComplaintSection() {
  const { firebaseUser, userRecord } = useAuth();
  const { pushToast } = usePlatform();

  const [categories, setCategories] = useState<string[]>([...DEFAULT_COMPLAINT_CATEGORIES]);
  const [modalOpen, setModalOpen] = useState(false);
  const [submittedRef, setSubmittedRef] = useState('');

  const [category, setCategory] = useState<string>(DEFAULT_COMPLAINT_CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [relatedReference, setRelatedReference] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getDoc(doc(db, 'platformSettings', 'complaints'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<ComplaintPlatformSettings>;
          if (Array.isArray(data.categories) && data.categories.length > 0) {
            setCategories(data.categories);
            setCategory(data.categories[0]);
          }
        }
      })
      .catch(() => {});
  }, []);

  const handleOpen = () => {
    setSubmittedRef('');
    setSubject('');
    setDetails('');
    setRelatedReference('');
    setFile(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setBusy(true);
    try {
      const complaintId = makeId('cmp');
      const reference = generateReference('TP-CMP');
      const now = new Date().toISOString();
      const clientName = (userRecord?.fullName || firebaseUser.displayName || 'TASKPAY Client').slice(0, 120);
      const clientEmail = (userRecord?.email || firebaseUser.email || '').slice(0, 200);

      let attachmentUrl = '';
      let attachmentName = '';
      if (file) {
        const uploaded = await uploadComplaintAttachment(firebaseUser.uid, complaintId, file);
        attachmentUrl = uploaded.url;
        attachmentName = uploaded.name;
      }

      await setDoc(doc(db, 'clientComplaints', complaintId), {
        reference,
        clientId: firebaseUser.uid,
        clientName,
        clientEmail,
        category: category.slice(0, 80),
        subject: subject.trim().slice(0, 200),
        details: details.trim().slice(0, 4000),
        ...(relatedReference.trim() ? { relatedReference: relatedReference.trim().slice(0, 120) } : {}),
        ...(attachmentUrl ? { attachmentUrl: attachmentUrl.slice(0, 1000), attachmentName: attachmentName.slice(0, 200) } : {}),
        status: 'new',
        createdAt: now,
        updatedAt: now,
      });

      await logComplaintActivity({
        complaintId,
        clientId: firebaseUser.uid,
        actorName: clientName,
        actorRole: userRecord?.role || 'client',
        action: 'complaint_submitted',
        details: `Complaint ${reference} submitted under "${category}".`,
      });

      await createNotification({
        userId: firebaseUser.uid,
        title: `Complaint Received (${reference})`,
        message: `Your complaint "${subject.trim().slice(0, 100)}" has been routed privately to the TASKPAY Support Team. Track updates under My Complaints.`,
        category: 'support',
      });

      setSubmittedRef(reference);
      pushToast(`Complaint ${reference} submitted securely.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to submit complaint.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="submit-complaint" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
      <div className="glass-panel rounded-2xl p-8 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 border border-white/[0.1]">
        <div className="flex items-start gap-4 max-w-2xl">
          <div className="w-12 h-12 rounded-2xl bg-[#38BDF8]/15 border border-[#38BDF8]/25 flex items-center justify-center shrink-0">
            <LifeBuoy className="w-6 h-6 text-[#38BDF8]" />
          </div>
          <div>
            <h2 className="tp-section-title text-[#F8FAFC] mb-2">Have a Concern? We&apos;re Here to Help.</h2>
            <p className="text-[15px] text-[#CBD5E1]/85 leading-relaxed">
              Submit a private complaint directly to the authorized TASKPAY Support Team. Your details, attachments, and replies remain strictly confidential and trackable from your dashboard under <strong>My Complaints</strong>.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button type="button" onClick={handleOpen} className={primaryBtnClass}>
            Submit a Complaint
          </button>
          {firebaseUser && (
            <Link to="/dashboard/complaints" className={secondaryBtnClass}>
              My Complaints
            </Link>
          )}
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={submittedRef ? 'Complaint Submitted' : 'Submit a Private Complaint'}
        subtitle={
          submittedRef
            ? 'Save your complaint reference for tracking.'
            : 'Complaints are private between you and authorized TASKPAY support staff.'
        }
        maxWidth="max-w-2xl"
      >
        {!firebaseUser ? (
          <div className="space-y-4 text-sm text-[#CBD5E1]">
            <div className="flex items-start gap-3 rounded-xl bg-amber-500/10 border border-amber-500/25 p-4 text-amber-100">
              <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <p>
                To keep your complaint and attachments private and linked to your account, please sign in before submitting a complaint.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 justify-end">
              <Link to="/login" className={primaryBtnClass}>Sign In</Link>
              <Link to="/register" className={secondaryBtnClass}>Create Client Account</Link>
            </div>
          </div>
        ) : submittedRef ? (
          <div className="space-y-5 text-center py-4">
            <CheckCircle2 className="w-12 h-12 text-[#00D98B] mx-auto" />
            <div>
              <p className="text-sm text-[#94A3B8]">Your unique complaint reference is</p>
              <p className="text-2xl font-bold font-mono text-[#F8FAFC] mt-1">{submittedRef}</p>
            </div>
            <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
              Our authorized Support Team has received your private submission. You will be notified as soon as support replies or updates its status.
            </p>
            <div className="flex justify-center gap-3">
              <Link to="/dashboard/complaints" onClick={() => setModalOpen(false)} className={primaryBtnClass}>
                Track in My Complaints
              </Link>
              <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnClass}>
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Client Name</label>
                <input
                  value={userRecord?.fullName || firebaseUser.displayName || ''}
                  readOnly
                  className={`${inputClass} opacity-75 cursor-not-allowed`}
                />
              </div>
              <div>
                <label className={labelClass}>Registered Email</label>
                <input
                  value={userRecord?.email || firebaseUser.email || ''}
                  readOnly
                  className={`${inputClass} opacity-75 cursor-not-allowed`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Complaint Category</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Related Transaction or Task Reference (Optional)</label>
                <input
                  value={relatedReference}
                  onChange={(e) => setRelatedReference(e.target.value)}
                  placeholder="e.g. TP-ACT-..., TP-WD-..., or Task ID"
                  maxLength={120}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Subject</label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your concern"
                maxLength={200}
                required
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Detailed Complaint</label>
              <textarea
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe what happened, relevant dates, and how we can help resolve this..."
                maxLength={4000}
                required
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Supporting Attachment (Optional — PDF, DOC, DOCX, JPG, PNG, max 10 MB)</label>
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs text-[#CBD5E1] cursor-pointer hover:bg-white/[0.08]">
                <Paperclip className="w-3.5 h-3.5" />
                {file ? file.name : 'Attach Supporting File'}
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnClass}>
                Cancel
              </button>
              <button type="submit" disabled={busy} className={primaryBtnClass}>
                {busy ? 'Submitting...' : 'Submit Private Complaint'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
