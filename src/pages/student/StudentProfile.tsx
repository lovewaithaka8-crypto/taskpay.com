import React, { useState } from 'react';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { COUNTRIES } from '../../lib/constants';
import { makeId } from '../../lib/validators';
import { PageHeader, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../../components/UIPrimitives';

export function StudentProfile() {
  const { firebaseUser, userRecord, studentProfile, refreshAuthProfile } = useAuth();
  const { pushToast } = usePlatform();

  const [fullName, setFullName] = useState(studentProfile?.fullName || userRecord?.fullName || '');
  const [phone, setPhone] = useState(studentProfile?.phone || userRecord?.phone || '');
  const [country, setCountry] = useState(studentProfile?.country || userRecord?.country || 'Kenya');
  const [institution, setInstitution] = useState(studentProfile?.institution || '');
  const [bio, setBio] = useState(studentProfile?.bio || '');
  const [busy, setBusy] = useState(false);

  const [quote, setQuote] = useState('');
  const [submittingQuote, setSubmittingQuote] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setBusy(true);
    try {
      const now = new Date().toISOString();
      await Promise.all([
        updateDoc(doc(db, 'studentProfiles', firebaseUser.uid), {
          fullName: fullName.trim().slice(0, 120),
          phone: phone.trim().slice(0, 40),
          country: country.trim().slice(0, 80),
          institution: institution.trim().slice(0, 160),
          bio: bio.trim().slice(0, 500),
          updatedAt: now,
        }),
        updateDoc(doc(db, 'users', firebaseUser.uid), {
          fullName: fullName.trim().slice(0, 120),
          phone: phone.trim().slice(0, 40),
          country: country.trim().slice(0, 80),
          updatedAt: now,
        }),
      ]);
      await refreshAuthProfile();
      pushToast('Profile updated.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update profile.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !quote.trim()) return;
    setSubmittingQuote(true);
    try {
      await setDoc(doc(db, 'testimonials', makeId('test')), {
        studentId: firebaseUser.uid,
        authorName: (fullName || userRecord?.fullName || 'Student').slice(0, 120),
        institution: institution.trim().slice(0, 160),
        quote: quote.trim().slice(0, 600),
        approved: false,
        createdAt: new Date().toISOString(),
      });
      setQuote('');
      pushToast('Thank you! Your testimonial was submitted for administrator review.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to submit testimonial.', 'error');
    } finally {
      setSubmittingQuote(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-8">
      <PageHeader
        title="My Profile"
        subtitle="Keep your contact and institution details accurate for verification and support."
      />

      <form onSubmit={handleSave} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-7 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Full name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} required />
          </div>
          <div>
            <label className={labelClass}>Email (read-only)</label>
            <input value={userRecord?.email || ''} readOnly className={`${inputClass} opacity-60`} />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Phone number</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Country</label>
            <select value={country} onChange={(e) => setCountry(e.target.value)} className={inputClass}>
              {COUNTRIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className={labelClass}>University / College (optional)</label>
          <input value={institution} onChange={(e) => setInstitution(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Short Bio</label>
          <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className={inputClass} />
        </div>
        <button type="submit" disabled={busy} className={primaryBtnClass}>
          {busy ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      {/* Genuine testimonial submission */}
      <form onSubmit={handleSubmitTestimonial} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-7 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#F8FAFC]">Share a Genuine Student Testimonial</h2>
          <p className="text-xs text-[#94A3B8] mt-1">
            Submitted testimonials remain private until reviewed and approved by the Super Admin.
          </p>
        </div>
        <textarea
          rows={3}
          value={quote}
          onChange={(e) => setQuote(e.target.value)}
          placeholder="Share your honest experience completing tasks or receiving payouts..."
          className={inputClass}
        />
        <button type="submit" disabled={submittingQuote || !quote.trim()} className={secondaryBtnClass}>
          {submittingQuote ? 'Submitting...' : 'Submit for Review'}
        </button>
      </form>
    </div>
  );
}
