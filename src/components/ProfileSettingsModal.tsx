"use client";

import React, { useState, useEffect, useRef } from "react";
import { ArrowDown01Icon, ArrowLeft02Icon, Camera01Icon, Cancel01Icon, Settings01Icon, WhatsappIcon } from "hugeicons-react";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import { updateProfile } from "@/lib/auth";
import { apiErrorMessage } from "@/lib/apiError";
import { fetchStates, fetchLGAs, State, LGA } from "@/lib/locations";
import { Avatar } from "@/components/layout/Navbar";
import { announceAvatarChange, useMyAvatar } from "@/hooks/useMyAvatar";

interface ProfileSettingsModalProps {
  initialData: {
    whatsapp_number: string;
    bio: string;
    first_name?: string;
    last_name?: string;
    state?: number | string | null;
    lga?: number | string | null;
  };
  onClose: () => void;
  onSuccess?: () => void;
}

// Same field look as checkout.
const inputClass =
  "w-full rounded-full border border-[#e2e2e2] bg-[#fafafa] px-[15px] py-[13px] text-[14px] font-normal text-[#444] outline-none placeholder:text-[#b0b0b0] focus:border-[#008000] disabled:opacity-50";
const labelClass = "mb-2 block text-[14px] font-medium text-[#111]";

const RequiredMark = () => <span className="ml-0.5 text-[#008000]" aria-hidden="true">*</span>;

const ProfileSettingsModal = ({ initialData, onClose, onSuccess }: ProfileSettingsModalProps) => {
  const [isClosing, setIsClosing] = useState(false);
  const [isOpening, setIsOpening] = useState(false);
  const { data: session } = useSession();
  const [isUpdating, setIsUpdating] = useState(false);
  const myAvatar = useMyAvatar();
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoMenu, setPhotoMenu] = useState<"options" | "preview" | null>(null);

  // The photo saves as soon as it is picked, separately from the form below.
  const savePhoto = async (file: File | null) => {
    const token = session?.access_token;
    if (!token) return;
    if (file && !file.type.startsWith("image/")) {
      toast.error("Choose an image file.");
      return;
    }
    if (file && file.size > 5 * 1024 * 1024) {
      toast.error("Choose a photo under 5 MB.");
      return;
    }
    setIsSavingPhoto(true);
    try {
      let profile: { avatar_url?: string | null };
      if (file) {
        const body = new FormData();
        body.append("avatar", file);
        profile = await updateProfile(body, token);
      } else {
        profile = await updateProfile({ avatar: null }, token);
      }
      announceAvatarChange(profile?.avatar_url || null);
      toast.success(file ? "Profile photo updated" : "Profile photo removed");
    } catch (error) {
      toast.error(apiErrorMessage(error, "Could not save your photo"));
    } finally {
      setIsSavingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  const [formData, setFormData] = useState({
    first_name: initialData.first_name || '',
    last_name: initialData.last_name || '',
    whatsapp_number: initialData.whatsapp_number || '',
    bio: initialData.bio || '',
    state: initialData.state ? String(initialData.state) : '',
    lga: initialData.lga ? String(initialData.lga) : '',
  });

  const [states, setStates] = useState<State[]>([]);
  const [lgas, setLgas] = useState<LGA[]>([]);

  useEffect(() => {
    const loadLocations = async () => {
      const statesData = await fetchStates();
      setStates(statesData);
      if (formData.state) {
        const lgasData = await fetchLGAs(Number(formData.state));
        setLgas(lgasData);
      }
    };
    loadLocations();
    // Locations load once when the drawer opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStateChange = async (stateId: string) => {
    setFormData((current) => ({ ...current, state: stateId, lga: '' }));
    if (stateId) {
      const lgasData = await fetchLGAs(Number(stateId));
      setLgas(lgasData);
    } else {
      setLgas([]);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => setIsOpening(true), 10);
    return () => clearTimeout(timer);
  }, []);

  const handleClose = () => {
    setIsClosing(true);
    setIsOpening(false);
    setTimeout(onClose, 300);
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.access_token) return;

    setIsUpdating(true);
    try {
      await updateProfile(
        { ...formData, state: formData.state || null, lga: formData.lga || null },
        (session as any).access_token,
      );
      toast.success("Profile updated successfully");
      if (onSuccess) onSuccess();
      handleClose();
    } catch (error) {
      toast.error(apiErrorMessage(error, "Failed to update profile"));
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end overflow-hidden sm:items-stretch sm:justify-end">
      {/* Backdrop */}
      <div
        className={`absolute inset-0 bg-[#008000]/5 backdrop-blur-sm transition-opacity duration-300 ${isClosing ? 'opacity-0' : 'opacity-100'}`}
        onClick={handleClose}
      />

      {/* Drawer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-settings-title"
        className={`relative flex h-[100dvh] w-full flex-col bg-white pt-[env(safe-area-inset-top)] shadow-2xl transition-transform duration-300 ease-out sm:h-full sm:w-[400px] sm:pt-0
          ${(!isOpening || isClosing) ? 'translate-y-full sm:translate-x-full' : 'translate-y-0 sm:translate-x-0'}`}
      >
        {/* Mobile header */}
        <div className="flex h-[60px] shrink-0 items-center gap-3 border-b border-[#e5e5e5] px-5 sm:hidden">
          <button type="button" onClick={handleClose} aria-label="Close settings" className="text-black">
            <ArrowLeft02Icon size={18} strokeWidth={1.8} />
          </button>
          <h3 id="profile-settings-title" className="text-[20px] font-semibold text-black">Profile Settings</h3>
        </div>

        {/* Desktop header */}
        <div className="hidden shrink-0 items-center justify-between p-6 sm:flex">
          <div className="flex items-center gap-3">
            <Settings01Icon className="text-[#008000]" size={24} />
            <h3 className="text-[20px] font-semibold text-black">Profile Settings</h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close settings"
            className="rounded-full p-2 text-black transition-colors hover:bg-zinc-100"
          >
            <Cancel01Icon size={22} />
          </button>
        </div>

        <form onSubmit={handleUpdateProfile} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-5 pb-6 pt-5 sm:px-6 sm:pt-0">
            <section className="border-b border-[#ededed] pb-6">
              <h4 className="text-[18px] font-semibold text-[#111]">Profile Photo</h4>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void savePhoto(e.target.files?.[0] ?? null)}
              />
              <div className="mt-4 flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => (myAvatar ? setPhotoMenu("options") : photoInputRef.current?.click())}
                  disabled={isSavingPhoto}
                  aria-label={myAvatar ? "Profile photo options" : "Upload a profile photo"}
                  className="relative rounded-full disabled:opacity-60"
                >
                  <Avatar name="Your profile photo" src={myAvatar} size="lg" />
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border border-black bg-[#008000] text-white">
                    <Camera01Icon size={13} strokeWidth={2} />
                  </span>
                </button>
                <p className="text-[13px] leading-snug text-[#777]">
                  {isSavingPhoto ? "Saving your photo..." : myAvatar ? "Tap your photo to view or replace it." : "Tap to add a photo buyers and sellers will see."}
                </p>
              </div>
            </section>

            <section className="border-b border-[#ededed] py-6">
              <h4 className="text-[18px] font-semibold text-[#111]">Your Name</h4>
              <div className="mt-4 flex gap-3">
                <div className="min-w-0 flex-1">
                  <label htmlFor="settings-first-name" className="sr-only">First name</label>
                  <input
                    id="settings-first-name"
                    type="text"
                    autoComplete="given-name"
                    placeholder="First Name"
                    value={formData.first_name}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <label htmlFor="settings-last-name" className="sr-only">Last name</label>
                  <input
                    id="settings-last-name"
                    type="text"
                    autoComplete="family-name"
                    placeholder="Last Name"
                    value={formData.last_name}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
            </section>

            <section className="border-b border-[#ededed] py-6">
              <h4 className="text-[18px] font-semibold text-[#111]">Store Details</h4>
              <p className="mt-1 text-[13px] text-[#8a8a8a]">
                Fields marked <span className="text-[#008000]">*</span> are needed before you can list a product.
              </p>

              <div className="mt-4">
                <label htmlFor="settings-whatsapp" className={labelClass}>WhatsApp number <span className="text-[12px] font-normal text-[#9a9a9a]">(Optional)</span></label>
                <div className="relative">
                  <WhatsappIcon size={18} className="pointer-events-none absolute left-[15px] top-1/2 -translate-y-1/2 text-[#9a9a9a]" />
                  <input
                    id="settings-whatsapp"
                    type="tel"
                    autoComplete="tel"
                    placeholder="+234..."
                    value={formData.whatsapp_number}
                    onChange={(e) => setFormData({ ...formData, whatsapp_number: e.target.value })}
                    className={`${inputClass} pl-[44px]`}
                  />
                </div>
                <p className="mt-2 px-[15px] text-[12px] text-[#9a9a9a]">Optional. Include the country code if you want buyers to reach you on WhatsApp too.</p>
              </div>

              <div className="mt-4">
                <label htmlFor="settings-bio" className={labelClass}>Public bio<RequiredMark /></label>
                <textarea
                  id="settings-bio"
                  rows={4}
                  placeholder="Tell the community about yourself..."
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  className="min-h-[112px] w-full resize-none rounded-[28px] border border-[#e2e2e2] bg-[#fafafa] px-[15px] py-[14px] text-[14px] font-normal leading-6 text-[#444] outline-none placeholder:text-[#b0b0b0] focus:border-[#008000]"
                />
              </div>
            </section>

            <section className="pt-6">
              <h4 className="text-[18px] font-semibold text-[#111]">Location</h4>
              <p className="mt-1 text-[13px] text-[#8a8a8a]">Buyers can filter products by state and LGA.</p>
              <div className="mt-4 flex gap-3">
                <div className="min-w-0 flex-1">
                  <label htmlFor="settings-state" className={labelClass}>State<RequiredMark /></label>
                  <div className="relative">
                    <select
                      id="settings-state"
                      value={formData.state}
                      onChange={(e) => handleStateChange(e.target.value)}
                      className={`${inputClass} appearance-none pr-10`}
                    >
                      <option value="">Select State</option>
                      {Array.isArray(states) && states.map((state) => (
                        <option key={state.id} value={state.id}>{state.name}</option>
                      ))}
                    </select>
                    <ArrowDown01Icon size={16} className="pointer-events-none absolute right-[15px] top-1/2 -translate-y-1/2 text-[#777]" />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <label htmlFor="settings-lga" className={labelClass}>LGA<RequiredMark /></label>
                  <div className="relative">
                    <select
                      id="settings-lga"
                      value={formData.lga}
                      onChange={(e) => setFormData({ ...formData, lga: e.target.value })}
                      disabled={!formData.state}
                      className={`${inputClass} appearance-none pr-10`}
                    >
                      <option value="">Select LGA</option>
                      {Array.isArray(lgas) && lgas.map((lga) => (
                        <option key={lga.id} value={lga.id}>{lga.name}</option>
                      ))}
                    </select>
                    <ArrowDown01Icon size={16} className="pointer-events-none absolute right-[15px] top-1/2 -translate-y-1/2 text-[#777]" />
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div className="shrink-0 border-t border-[#ededed] px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-6">
            <button
              type="submit"
              disabled={isUpdating}
              className="flex h-[52px] w-full items-center justify-center rounded-full border border-black bg-[#008000] px-4 text-[14px] font-semibold text-white shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5 disabled:opacity-50"
            >
              {isUpdating ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
      {photoMenu === "options" && (
        <div className="fixed inset-0 z-[130] flex items-end justify-center" role="dialog" aria-modal="true" aria-label="Profile photo options">
          <button type="button" aria-label="Close" onClick={() => setPhotoMenu(null)} className="absolute inset-0 bg-black/40" />
          <div
            className="relative w-full max-w-[480px] rounded-t-[28px] bg-white px-5 pt-3 sm:mb-6 sm:rounded-[28px]"
            style={{ paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}
          >
            <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-[#e2e2e2] sm:hidden" />
            <h2 className="text-center text-[18px] font-semibold text-black">Profile photo</h2>
            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setPhotoMenu("preview")}
                className="h-[52px] w-full rounded-full border border-black bg-white text-[14px] font-semibold text-zinc-950 shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5"
              >
                Preview photo
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhotoMenu(null);
                  photoInputRef.current?.click();
                }}
                className="h-[52px] w-full rounded-full border border-black bg-[#008000] text-[14px] font-semibold text-white shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5"
              >
                Replace photo
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhotoMenu(null);
                  void savePhoto(null);
                }}
                className="py-2 text-[14px] font-medium text-[#f06a6a]"
              >
                Remove photo
              </button>
            </div>
          </div>
        </div>
      )}

      {photoMenu === "preview" && myAvatar && (
        <div className="fixed inset-0 z-[130] flex flex-col bg-black" role="dialog" aria-modal="true" aria-label="Profile photo preview">
          <div className="flex h-[60px] shrink-0 items-center px-5" style={{ marginTop: "env(safe-area-inset-top)" }}>
            <button type="button" onClick={() => setPhotoMenu("options")} aria-label="Back" className="text-white">
              <ArrowLeft02Icon size={20} strokeWidth={1.8} />
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={myAvatar} alt="Your profile photo" className="max-h-full max-w-full rounded-[24px] object-contain" />
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfileSettingsModal;
