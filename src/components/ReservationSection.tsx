import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Calendar, Clock, Users, CheckCircle2, MapPin, Phone } from 'lucide-react';
import {
  addReservation,
  getSettings,
  subscribeToDataChanges,
} from '../services/dataService';
import {
  generateTimeSlotsFromHours,
  getTodayIsoDate,
  formatDateDdMmYyyy,
  parseDdMmYyyyToIso,
} from '../services/orderService';
import { CafeSettings } from '../types/cafe';
import { WordRevealHeading, SafeReveal } from './MotionPrimitives';

interface ReservationSectionProps {
  onShowToast: (msg: string) => void;
}

export const ReservationSection: React.FC<ReservationSectionProps> = ({ onShowToast }) => {
  const [settings, setSettings] = useState<CafeSettings>(() => getSettings());
  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const [isoDate, setIsoDate] = useState(todayIso);
  const [ddMmDate, setDdMmDate] = useState(() => formatDateDdMmYyyy(todayIso));
  const [dateError, setDateError] = useState<string | null>(null);
  const [formShake, setFormShake] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [guests, setGuests] = useState<number>(2);
  const [seating, setSeating] = useState<string>(
    () => getSettings().seatingOptions[0] || 'Indoor'
  );
  const [specialRequests, setSpecialRequests] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [confirmedRef, setConfirmedRef] = useState<string>('');
  const hiddenPickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return subscribeToDataChanges(() => {
      const next = getSettings();
      setSettings(next);
      if (next.seatingOptions.length > 0 && !next.seatingOptions.includes(seating)) {
        setSeating(next.seatingOptions[0]);
      }
    });
  }, [seating]);

  const timeSlots = useMemo(
    () => generateTimeSlotsFromHours(settings, isoDate, true),
    [settings, isoDate]
  );

  const [time, setTime] = useState<string>(() => timeSlots[0] || '');

  useEffect(() => {
    if (timeSlots.length > 0 && !timeSlots.includes(time)) {
      setTime(timeSlots[0]);
    } else if (timeSlots.length === 0) {
      setTime('');
    }
  }, [timeSlots, time]);

  const handleDdMmInput = (val: string) => {
    setDdMmDate(val);
    setDateError(null);
    const parsedIso = parseDdMmYyyyToIso(val);
    if (parsedIso) {
      if (parsedIso < todayIso) {
        setDateError('Please choose today or a future date.');
      } else {
        setIsoDate(parsedIso);
      }
    }
  };

  const handleNativeDateChange = (nextIso: string) => {
    if (!nextIso) return;
    if (nextIso < todayIso) {
      setDateError('Please choose today or a future date.');
      return;
    }
    setDateError(null);
    setIsoDate(nextIso);
    setDdMmDate(formatDateDdMmYyyy(nextIso));
  };

  const triggerShake = () => {
    setFormShake(false);
    requestAnimationFrame(() => setFormShake(true));
    window.setTimeout(() => setFormShake(false), 380);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedIso = parseDdMmYyyyToIso(ddMmDate);
    if (!parsedIso || parsedIso < todayIso) {
      setDateError('Enter a valid date in dd/mm/yyyy format (today or later).');
      triggerShake();
      return;
    }
    if (!name.trim() || !phone.trim() || !time) {
      triggerShake();
      return;
    }

    const formattedDate = formatDateDdMmYyyy(parsedIso);
    const created = addReservation({
      name: name.trim(),
      phone: phone.trim(),
      date: formattedDate,
      time,
      guests,
      seating,
      specialRequests: specialRequests.trim() || undefined,
    });
    setConfirmedRef(created.id);
    setSubmitted(true);
    onShowToast(`Table request received for ${name.trim()} on ${formattedDate} at ${time}`);
  };

  const monFri = settings.hoursSchedule[0];
  const weekend = settings.hoursSchedule[5];
  const guestOptions = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  return (
    <section
      id="reserve"
      data-section-bg="canvas"
      className="bg-canvas py-12 md:py-[72px] px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left Info */}
        <SafeReveal className="lg:col-span-5 space-y-5">
          <div>
            <span className="tch-eyebrow text-primary">Table Booking</span>
            <WordRevealHeading
              prefix="Reserve your"
              accent="table"
              align="left"
              className="mt-2.5"
            />
          </div>

          <p className="text-[16px] sm:text-[17px] text-muted leading-relaxed">
            Planning a relaxed coffee catch-up, family meal, or weekend treat? Book a table ahead
            of time and we will have your seating ready at{' '}
            <strong className="text-ink font-semibold">{settings.cafeName}</strong>.
          </p>

          <div className="tch-card p-5 sm:p-6 space-y-4 text-[15px]">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div>
                <div className="tch-eyebrow text-muted">Location</div>
                <div className="text-ink mt-1 leading-relaxed">{settings.address}</div>
              </div>
            </div>

            <div className="flex items-start gap-3 pt-4 border-t border-line">
              <Clock className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div>
                <div className="tch-eyebrow text-muted">Opening Hours</div>
                <div className="text-ink mt-1 tabular-nums space-y-0.5">
                  <div>
                    Mon – Fri:{' '}
                    {monFri ? `${monFri.open} – ${monFri.close}` : '10:00 AM – 10:00 PM'}
                  </div>
                  <div>
                    Sat – Sun:{' '}
                    {weekend ? `${weekend.open} – ${weekend.close}` : '10:00 AM – 10:30 PM'}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 pt-4 border-t border-line">
              <Phone className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div>
                <div className="tch-eyebrow text-muted">Direct Line</div>
                <a
                  href={`tel:${settings.phone.replace(/\s+/g, '')}`}
                  className="text-primary hover:underline font-semibold tabular-nums mt-1 inline-block"
                >
                  {settings.phone}
                </a>
              </div>
            </div>
          </div>
        </SafeReveal>

        {/* Right Form */}
        <SafeReveal delay={0.04} className="lg:col-span-7">
          <div className={`tch-card p-6 sm:p-8 ${formShake ? 'animate-shake' : ''}`}>
            {submitted ? (
              <div className="py-8 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-olive/12 border border-olive flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7 text-olive" />
                </div>
                <h3 className="font-serif text-3xl font-semibold text-ink">
                  Reservation Request Sent
                </h3>
                <p className="text-[16px] text-muted max-w-md mx-auto">
                  Thank you, <strong className="text-ink">{name}</strong>. Your table for{' '}
                  <strong className="text-ink">
                    {guests === 12
                      ? '12+ guests'
                      : `${guests} ${guests === 1 ? 'guest' : 'guests'}`}
                  </strong>{' '}
                  ({seating}) on <strong className="text-ink">{ddMmDate}</strong> at{' '}
                  <strong className="text-ink">{time}</strong> has been logged for our team.
                </p>
                {confirmedRef && (
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-sand border border-line text-[13px] font-semibold tabular-nums text-ink">
                    <CheckCircle2 className="w-4 h-4 text-olive" />
                    <span>Ref: {confirmedRef}</span>
                  </div>
                )}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setName('');
                      setPhone('');
                      setSpecialRequests('');
                    }}
                    className="tch-btn-secondary"
                  >
                    Book another table
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="res-name"
                      className="block text-[13px] font-semibold text-ink mb-1.5"
                    >
                      Your Name *
                    </label>
                    <input
                      id="res-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Ananya Sen"
                      className="tch-input"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="res-phone"
                      className="block text-[13px] font-semibold text-ink mb-1.5"
                    >
                      Phone Number *
                    </label>
                    <input
                      id="res-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      className="tch-input tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Date dd/mm/yyyy */}
                  <div>
                    <label
                      htmlFor="res-date"
                      className="block text-[13px] font-semibold text-ink mb-1.5"
                    >
                      Date (dd/mm/yyyy)
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="res-date"
                        type="text"
                        inputMode="numeric"
                        data-reservation-date="true"
                        value={ddMmDate}
                        onChange={(e) => handleDdMmInput(e.target.value)}
                        placeholder="dd/mm/yyyy"
                        className="tch-input !pr-11 tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => hiddenPickerRef.current?.showPicker?.()}
                        aria-label="Pick date from calendar"
                        className="absolute right-2 w-9 h-9 rounded-lg flex items-center justify-center text-primary hover:bg-sand cursor-pointer"
                      >
                        <Calendar className="w-4 h-4" />
                      </button>
                      <input
                        ref={hiddenPickerRef}
                        type="date"
                        min={todayIso}
                        value={isoDate}
                        onChange={(e) => handleNativeDateChange(e.target.value)}
                        aria-hidden="true"
                        tabIndex={-1}
                        className="sr-only"
                      />
                    </div>
                    {dateError && (
                      <p className="mt-1 text-[13px] font-medium text-danger">{dateError}</p>
                    )}
                  </div>

                  {/* Opening-Hours Time Slots */}
                  <div>
                    <label
                      htmlFor="res-time"
                      className="block text-[13px] font-semibold text-ink mb-1.5"
                    >
                      Time Slot
                    </label>
                    <select
                      id="res-time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      disabled={timeSlots.length === 0}
                      className="tch-input tabular-nums disabled:opacity-60"
                    >
                      {timeSlots.length === 0 ? (
                        <option value="">No open slots left today</option>
                      ) : (
                        timeSlots.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {/* Guests 1-12+ */}
                  <div>
                    <label
                      htmlFor="res-guests"
                      className="block text-[13px] font-semibold text-ink mb-1.5"
                    >
                      <Users className="w-3.5 h-3.5 inline mr-1" />
                      Guests
                    </label>
                    <select
                      id="res-guests"
                      value={guests}
                      onChange={(e) => setGuests(Number(e.target.value))}
                      className="tch-input tabular-nums"
                    >
                      {guestOptions.map((n) => (
                        <option key={n} value={n}>
                          {n === 12 ? '12+ Guests' : `${n} ${n === 1 ? 'Guest' : 'Guests'}`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Seating Preference Chips */}
                <div>
                  <span className="block text-[13px] font-semibold text-ink mb-2">
                    Seating Preference
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(settings.seatingOptions.length > 0
                      ? settings.seatingOptions
                      : ['Indoor', 'Family table']
                    ).map((opt) => {
                      const active = seating === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setSeating(opt)}
                          className={`min-h-[44px] px-5 rounded-full text-[14px] font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-ink text-on-dark border-ink'
                              : 'bg-transparent text-ink border-ink/30 hover:border-ink'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="res-notes"
                    className="block text-[13px] font-semibold text-ink mb-1.5"
                  >
                    Special Requests (Optional)
                  </label>
                  <input
                    id="res-notes"
                    type="text"
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="High chair, birthday note, quiet corner..."
                    className="tch-input"
                  />
                </div>

                <button
                  type="submit"
                  disabled={timeSlots.length === 0}
                  className="tch-btn-primary w-full disabled:opacity-50"
                >
                  Confirm table reservation
                </button>
              </form>
            )}
          </div>
        </SafeReveal>
      </div>
    </section>
  );
};
