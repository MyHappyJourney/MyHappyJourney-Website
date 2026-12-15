'use client';

import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  DollarSign,
  Plus,
  Minus,
  Send,
  Loader2,
  CheckCircle2,
  Shield,
  Clock,
  Compass,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { submitLeadToCRM } from '../services/leadService';
import {
  CRMLeadPayload,
  BUDGET_OPTIONS,
  TOP_DEPARTURE_CITIES,
  KERALA_DURATION_OPTIONS,
  DESTINATION_OPTIONS,
} from '../constants/crm';
import { getAttribution } from '../utils/attribution';
import { getVisitorId } from '../utils/visitorId';
import { WHATSAPP_NUMBER } from '../data/tourData';
import { WhatsAppIcon } from './WhatsAppIcon';
import { RootState } from '../store/store';
import {
  setName,
  setEmail,
  setPhone,
  setCity,
  setDestination,
  setFromDate,
  setDuration,
  setAdults,
  setChildren,
  setBudget,
  setTravelMode,
  setTicketBooked,
  setPlanningIntent,
  setCurrentStep,
  resetForm,
  defaultFields,
} from '../store/leadFormSlice';

export interface CrmLeadFormProps {
  destination: string;
  instanceId: string;
  durations?: string[];
  durationOptions?: string[];
  selectedDuration?: string;
  isDestinationSelectable?: boolean;
  formTitle?: string;
  formSubtitle?: string;
  submitButtonText?: string;
  badgeText?: string;
  onSuccess?: (enquiryId: string | number | null) => void;
  isModal?: boolean;
  showPickupPointField?: boolean;
  defaultPickupPoint?: string;
}

const PICKUP_POINT_OPTIONS = [
  'Cochin Airport (COK)',
  'Ernakulam Jn/Town',
  'Aluva',
  'Trivandrum Airport/Central',
  'Calicut Airport/Station',
  'Other',
];

export const CrmLeadForm: React.FC<CrmLeadFormProps> = ({
  destination: initialDestinationProp,
  instanceId,
  durations,
  durationOptions,
  selectedDuration,
  isDestinationSelectable = false,
  formTitle = 'Request Your Custom Kerala Tour Quote',
  formSubtitle = 'Instant price estimate • 100% Customized Itinerary • No Hidden Charges',
  submitButtonText = 'Get Free Kerala Quote',
  badgeText,
  onSuccess,
  isModal = false,
  showPickupPointField = false,
  defaultPickupPoint,
}) => {
  const activeDurations =
    durationOptions && durationOptions.length > 0
      ? durationOptions
      : durations && durations.length > 0
      ? durations
      : KERALA_DURATION_OPTIONS;

  const initialDuration =
    selectedDuration && activeDurations.includes(selectedDuration)
      ? selectedDuration
      : activeDurations[0] || '6 NIGHTS / 7 DAYS (6N / 7D)';

  const dispatch = useDispatch();
  const fields = useSelector((state: RootState) => state.leadForm.instances[instanceId]) || defaultFields(initialDuration, initialDestinationProp || 'Kerala');
  
  const name = fields.name;
  const email = fields.email;
  const phone = fields.phone;
  const city = fields.city;
  const destination = fields.destination;
  const fromDate = fields.fromDate;
  const duration = fields.duration;
  const adults = fields.adults;
  const children = fields.children;
  const budget = fields.budget;
  const travel_mode = fields.travel_mode;
  const ticket_booked = fields.ticket_booked;
  const planning_intent = fields.planning_intent;
  const currentStep = fields.currentStep;

  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [enquiryId, setEnquiryId] = useState<string | number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pickupPoint, setPickupPoint] = useState<string>(
    defaultPickupPoint || PICKUP_POINT_OPTIONS[0]
  );

  useEffect(() => {
    if (defaultPickupPoint) {
      setPickupPoint(defaultPickupPoint);
    }
  }, [defaultPickupPoint]);

  // Sync props if changed
  useEffect(() => {
    if (initialDestinationProp) {
      dispatch(setDestination({ instanceId, value: initialDestinationProp }));
    }
  }, [initialDestinationProp, dispatch, instanceId]);

  useEffect(() => {
    if (selectedDuration && activeDurations.includes(selectedDuration)) {
      dispatch(setDuration({ instanceId, value: selectedDuration }));
    } else if (!activeDurations.includes(duration)) {
      dispatch(setDuration({ instanceId, value: activeDurations[0] || '6 NIGHTS / 7 DAYS (6N / 7D)' }));
    }
  }, [selectedDuration, activeDurations, dispatch, instanceId]);

  // Adults stepper handlers (Min 2, Max 20)
  const handleDecrementAdults = (e: React.MouseEvent) => {
    e.preventDefault();
    dispatch(setAdults({ instanceId, value: adults > 2 ? adults - 1 : 2 }));
  };

  const handleIncrementAdults = (e: React.MouseEvent) => {
    e.preventDefault();
    dispatch(setAdults({ instanceId, value: adults < 20 ? adults + 1 : 20 }));
  };

  // Children stepper handlers (Min 0, Max 10)
  const handleDecrementChildren = (e: React.MouseEvent) => {
    e.preventDefault();
    dispatch(setChildren({ instanceId, value: children > 0 ? children - 1 : 0 }));
  };

  const handleIncrementChildren = (e: React.MouseEvent) => {
    e.preventDefault();
    dispatch(setChildren({ instanceId, value: children < 10 ? children + 1 : 10 }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMessage(null);

    // Validation
    const trimmedName = name.trim();
    const cleanPhone = phone.replace(/\D/g, '');

    if (currentStep === 1) {
      if (!trimmedName || trimmedName.length < 2) {
        setErrorMessage('Please enter your full name (minimum 2 characters).');
        return;
      }

      if (!cleanPhone || cleanPhone.length < 10) {
        setErrorMessage('Please enter a valid 10-digit mobile phone number.');
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!email.trim() || !emailRegex.test(email.trim())) {
        setErrorMessage('Please enter a valid email address.');
        return;
      }

      if (!city.trim() || city.trim().length < 2) {
        setErrorMessage('Please enter your departure city.');
        return;
      }

      dispatch(setCurrentStep({ instanceId, value: 2 }));
      return;
    }

    const trimmedDate = fromDate.trim();
    if (!trimmedDate) {
      setErrorMessage('Please select your travel date.');
      return;
    }

    const todayStr = new Date().toISOString().split('T')[0];
    if (trimmedDate < todayStr) {
      setErrorMessage('Travel date cannot be in the past.');
      return;
    }

    if (!duration.trim()) {
      setErrorMessage('Please select a tour duration.');
      return;
    }

    if (adults < 2) {
      setErrorMessage('Number of adults must be at least 2.');
      return;
    }

    if (children < 0) {
      setErrorMessage('Number of children cannot be negative.');
      return;
    }

    if (!travel_mode) {
      setErrorMessage('Please select how you are planning to reach Kerala (Flight or Train).');
      return;
    }

    if (!ticket_booked) {
      setErrorMessage('Please indicate whether your flight or train ticket is booked.');
      return;
    }

    if (!planning_intent) {
      setErrorMessage('Please select whether you are planning to book or just looking at options.');
      return;
    }

    // Construct Exact CRM payload
    const attribution = getAttribution();
    const crmPayload: CRMLeadPayload = {
      name: trimmedName,
      email: email.trim(),
      phone: cleanPhone,
      city: city.trim(),
      destination: destination.trim(),
      from_date: trimmedDate,
      duration: duration.trim(),
      adults: Number(adults),
      children: Number(children),
      budget: budget.trim(),
      travel_mode: travel_mode.trim(),
      ticket_booked: ticket_booked.trim(),
      planning_intent: planning_intent.trim(),
      visitor_id: getVisitorId(),
      ...(showPickupPointField && pickupPoint ? { pickup_point: pickupPoint } : {}),
      ...attribution,
    };

    setLoading(true);
    const result = await submitLeadToCRM(crmPayload, destination);
    setLoading(false);

    if (result.success && result.ok) {
      setSubmitted(true);
      setEnquiryId(result.enquiry_id || null);
      if (onSuccess) {
        onSuccess(result.enquiry_id || null);
      }

      // Automatically redirect for specialized landing pages
      if (typeof window !== 'undefined') {
        const path = window.location.pathname;
        let redirectUrl = '';
        let packageName = "";
        if (
          path.startsWith("/kerala/kerala-honeymoon-tour-packages") ||
          path.startsWith("/kerala/kerala-honeymoon-packages")
        ) {
          packageName = "Kerala Honeymoon Package";
        } else if (
          path.startsWith("/kerala/kerala-family-holiday-tour-packages") ||
          path.startsWith("/kerala/kerala-family-holiday-packages")
        ) {
          packageName = "Kerala Family Holiday Package";
        } else if (
          path.startsWith("/kerala/kerala-senior-citizen-tour-packages") ||
          path.startsWith("/kerala/kerala-senior-citizen-tours")
        ) {
          packageName = "Kerala Senior Citizen Tour";
        } else if (path.startsWith("/kerala/kerala-group-tour-packages")) {
          packageName = "Kerala Group Tour Package";
        } else if (
          path.startsWith("/kerala/kerala-luxury-holiday-tour-packages") ||
          path.startsWith("/kerala/kerala-luxury-holiday-packages")
        ) {
          packageName = "Kerala Luxury Holiday Package";
        } else if (path.startsWith("/kerala/kerala-school-college-tour-packages")) {
          packageName = "Kerala School & College Tour Package";
        } else if (path === "/kerala-family" || path === "/kerala-family-tours" || path.startsWith("/kerala-family/") || path.startsWith("/kerala-family-tours/")) {
          packageName = "Kerala Family Holiday Package";
        } else if (path === "/kerala-honeymoon" || path.startsWith("/kerala-honeymoon/")) {
          packageName = "Kerala Honeymoon Package";
        } else if (path === "/kerala-senior" || path === "/kerala-senior-citizen-tours" || path.startsWith("/kerala-senior/") || path.startsWith("/kerala-senior-citizen-tours/")) {
          packageName = "Kerala Senior Citizen Tour";
        } else if (path === "/kerala" || path.startsWith("/kerala/")) {
          packageName = "Kerala Tour Package";
        }

        if (packageName) {
          const queryParams: string[] = [
            `package=${encodeURIComponent(packageName)}`,
            `name=${encodeURIComponent(name || '')}`,
            `email=${encodeURIComponent(email || '')}`,
            `phone=${encodeURIComponent(phone || '')}`,
            `city=${encodeURIComponent(city || '')}`,
            `destination=${encodeURIComponent(destination || '')}`,
            `from_date=${encodeURIComponent(fromDate || '')}`,
            `duration=${encodeURIComponent(duration || '')}`,
            `adults=${encodeURIComponent(adults ?? 2)}`,
            `children=${encodeURIComponent(children ?? 0)}`,
          ];
          if (budget && budget.trim()) {
            queryParams.push(`budget=${encodeURIComponent(budget.trim())}`);
          }
          redirectUrl = `/kerala/thank-you?${queryParams.join('&')}`;
        }

        if (redirectUrl) {
          window.location.href = redirectUrl;
        }
      }
    } else {
      setErrorMessage(
        result.message ||
          'We could not complete your request just now. Please try again or tap WhatsApp below.'
      );
    }
  };

  const handleReset = () => {
    setSubmitted(false);
    setEnquiryId(null);
    setErrorMessage(null);
    setPickupPoint(defaultPickupPoint || PICKUP_POINT_OPTIONS[0]);
    dispatch(resetForm({ instanceId, duration: initialDuration, destination: initialDestinationProp }));
  };

  const whatsappMsg = encodeURIComponent(
    `Hi MyHappyJourney, I would like to get a quote for ${destination}.\n\nName: ${
      name || 'Traveler'
    }\nCity: ${city || 'India'}\nDuration: ${duration}\nTravel Date: ${
      fromDate || 'Flexible'
    }\nGuests: ${adults} Adults, ${children} Children\nBudget: ${budget || 'Flexible'}`
  );
  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${whatsappMsg}`;

  const minDateString = new Date().toISOString().split('T')[0];

  if (submitted) {
    return (
      <div className="text-center py-6 sm:py-8 space-y-4 animate-fade-in font-sans">
        <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
          <CheckCircle2 className="w-10 h-10 text-emerald-600" />
        </div>

        <div>
          <span className="bg-emerald-50 border border-emerald-200 text-emerald-800 font-extrabold text-[11px] px-3 py-1 rounded-full uppercase tracking-wider inline-block">
            ENQUIRY CONFIRMED
          </span>
          <h3 className="text-2xl sm:text-3xl font-black text-gray-900 mt-2">
            Thank you! Your enquiry has been received.
          </h3>
          {enquiryId && (
            <div className="inline-block mt-2 px-3.5 py-1 bg-blue-50 border border-blue-200 rounded-full text-xs font-bold text-[#0B3996]">
              Enquiry Reference: #{enquiryId}
            </div>
          )}
          <p className="text-xs sm:text-sm font-semibold text-gray-700 mt-2 max-w-md mx-auto">
            Our travel expert will contact you shortly with a personalized itinerary &amp; best quote!
          </p>
        </div>

        <div className="pt-2 max-w-sm mx-auto space-y-3">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-11 bg-[#25D366] hover:bg-[#20bd5a] text-white font-extrabold rounded-xl flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all text-xs sm:text-sm"
          >
            <WhatsAppIcon className="w-4 h-4 fill-white" />
            <span>Chat on WhatsApp for Instant Itinerary</span>
          </a>

          <button
            type="button"
            onClick={handleReset}
            className="text-xs text-gray-500 font-semibold underline hover:text-gray-800 cursor-pointer pt-1"
          >
            Submit another enquiry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full font-sans">
      {/* Header if not in compact modal */}
      {(formTitle || badgeText) && (
        <div className="mb-4 sm:mb-5">
          {badgeText && (
            <div className="inline-flex items-center gap-1.5 bg-[#EBF2FF] text-[#0B3996] px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider mb-1.5">
              <Compass className="w-3.5 h-3.5 text-[#0B3996]" />
              <span>{badgeText}</span>
            </div>
          )}
          {formTitle && (
            <h3
              className={`${
                isModal ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
              } font-black text-gray-900 tracking-tight`}
            >
              {formTitle}
            </h3>
          )}
          {formSubtitle && (
            <p className="text-xs sm:text-sm text-gray-600 mt-0.5 font-medium">
              {formSubtitle}
            </p>
          )}
        </div>
      )}

      {/* Step Indicator */}
      <div className="mb-4">
        <div className="flex items-center justify-between text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">
          <span>{currentStep === 1 ? 'Step 1: Contact Info' : 'Step 2: Travel Details'}</span>
          <span className="text-[#0B3996]">Step {currentStep} of 2</span>
        </div>
        <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden flex">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              currentStep === 1 ? 'w-1/2 bg-[#0B3996]' : 'w-full bg-[#FF4B00]'
            }`}
          />
        </div>
      </div>

      {errorMessage && (
        <div className="mb-4 p-3.5 bg-amber-50 text-amber-900 text-xs font-semibold rounded-xl border border-amber-200 space-y-2.5">
          <p>{errorMessage}</p>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-9 bg-[#25D366] hover:bg-[#20bd5a] text-white font-bold rounded-lg flex items-center justify-center gap-2 shadow-xs transition-colors no-underline"
          >
            <WhatsAppIcon className="w-4 h-4 fill-white" />
            <span>Chat on WhatsApp for Instant Quote</span>
          </a>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-3.5">
        {currentStep === 1 ? (
          <>
            {/* Row 1: Full Name & Mobile Number */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <User className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => dispatch(setName({ instanceId, value: e.target.value }))}
                    placeholder="e.g. Karthik"
                    className="w-full pl-8 pr-3 h-10.5 bg-gray-50 border border-gray-300 rounded-xl text-xs sm:text-sm text-gray-900 focus:bg-white focus:border-[#0B3996] focus:ring-2 focus:ring-[#0B3996]/20 transition-all outline-none font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Mobile Number <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <Phone className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => dispatch(setPhone({ instanceId, value: e.target.value }))}
                    placeholder="e.g. 8217873708"
                    className="w-full pl-8 pr-3 h-10.5 bg-gray-50 border border-gray-300 rounded-xl text-xs sm:text-sm text-gray-900 focus:bg-white focus:border-[#0B3996] focus:ring-2 focus:ring-[#0B3996]/20 transition-all outline-none font-medium"
                  />
                </div>
              </div>
            </div>

            {/* Row 2: Email Address & Departure City */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <Mail className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => dispatch(setEmail({ instanceId, value: e.target.value }))}
                    placeholder="e.g. brrealestates@gmail.com"
                    className="w-full pl-8 pr-3 h-10.5 bg-gray-50 border border-gray-300 rounded-xl text-xs sm:text-sm text-gray-900 focus:bg-white focus:border-[#0B3996] focus:ring-2 focus:ring-[#0B3996]/20 transition-all outline-none font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Departure City <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <MapPin className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="text"
                    required
                    list="departure-cities-list"
                    value={city}
                    onChange={(e) => dispatch(setCity({ instanceId, value: e.target.value }))}
                    placeholder="e.g. Bangalore"
                    className="w-full pl-8 pr-3 h-10.5 bg-gray-50 border border-gray-300 rounded-xl text-xs sm:text-sm text-gray-900 focus:bg-white focus:border-[#0B3996] focus:ring-2 focus:ring-[#0B3996]/20 transition-all outline-none font-medium"
                  />
                  <datalist id="departure-cities-list">
                    {TOP_DEPARTURE_CITIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>
            </div>

            {/* Step 1 Continue Button */}
            <div className="pt-1.5 sm:pt-2">
              <button
                type="submit"
                className="w-full h-12 bg-[#FF4B00] hover:bg-[#e04200] text-white font-extrabold text-sm sm:text-base rounded-xl shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Row 3: Destination & Duration */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Destination <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  {isDestinationSelectable ? (
                    <select
                      value={destination}
                      onChange={(e) => dispatch(setDestination({ instanceId, value: e.target.value }))}
                      className="w-full px-3 h-10.5 bg-gray-50 border border-gray-300 rounded-xl text-xs sm:text-sm text-gray-900 focus:bg-white focus:border-[#0B3996] focus:ring-2 focus:ring-[#0B3996]/20 transition-all outline-none font-medium cursor-pointer"
                    >
                      {DESTINATION_OPTIONS.map((dest) => (
                        <option key={dest} value={dest}>
                          {dest}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      readOnly
                      value={destination}
                      className="w-full px-3 h-10.5 bg-gray-100 border border-gray-300 rounded-xl text-xs sm:text-sm text-[#0B3996] font-bold outline-none cursor-not-allowed"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Duration <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <Clock className="w-3.5 h-3.5" />
                  </div>
                  <select
                    value={duration}
                    onChange={(e) => dispatch(setDuration({ instanceId, value: e.target.value }))}
                    className="w-full pl-8 pr-3 h-10.5 bg-gray-50 border border-gray-300 rounded-xl text-xs sm:text-sm text-gray-900 focus:bg-white focus:border-[#0B3996] focus:ring-2 focus:ring-[#0B3996]/20 transition-all outline-none font-medium cursor-pointer"
                  >
                    {activeDurations.map((dur) => (
                      <option key={dur} value={dur}>
                        {dur}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Row 4: Travel Date & Budget */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Travel Date <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <Calendar className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="date"
                    required
                    min={minDateString}
                    value={fromDate}
                    onChange={(e) => dispatch(setFromDate({ instanceId, value: e.target.value }))}
                    className="w-full pl-8 pr-3 h-10.5 bg-gray-50 border border-gray-300 rounded-xl text-xs sm:text-sm text-gray-900 focus:bg-white focus:border-[#0B3996] focus:ring-2 focus:ring-[#0B3996]/20 transition-all outline-none font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Budget (Per Person)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <DollarSign className="w-3.5 h-3.5" />
                  </div>
                  <select
                    value={budget}
                    onChange={(e) => dispatch(setBudget({ instanceId, value: e.target.value }))}
                    className="w-full pl-8 pr-3 h-10.5 bg-gray-50 border border-gray-300 rounded-xl text-xs sm:text-sm text-gray-900 focus:bg-white focus:border-[#0B3996] focus:ring-2 focus:ring-[#0B3996]/20 transition-all outline-none font-medium cursor-pointer"
                  >
                    <option value="">Select Budget (Optional)</option>
                    {BUDGET_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Travel Mode Field: How are you planning to reach Kerala? */}
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                How are you planning to reach Kerala? <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                {['Flight', 'Train'].map((mode) => {
                  const isSelected = travel_mode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => dispatch(setTravelMode({ instanceId, value: mode }))}
                      className={`h-10.5 rounded-xl border text-xs sm:text-sm font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs ${
                        isSelected
                          ? 'bg-[#0B3996] text-white border-[#0B3996] shadow-md ring-2 ring-[#0B3996]/20'
                          : 'bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100'
                      }`}
                    >
                      <span>{mode === 'Flight' ? '✈️' : '🚆'}</span>
                      <span>{mode}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Cascading Ticket Booked Field: Flight / Train Ticket Booked? */}
            {travel_mode && (
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Flight / Train Ticket Booked? <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {['Yes', 'No'].map((option) => {
                    const isSelected = ticket_booked === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => dispatch(setTicketBooked({ instanceId, value: option }))}
                        className={`h-10.5 rounded-xl border text-xs sm:text-sm font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs ${
                          isSelected
                            ? 'bg-[#0B3996] text-white border-[#0B3996] shadow-md ring-2 ring-[#0B3996]/20'
                            : 'bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100'
                        }`}
                      >
                        <span>{option}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Mandatory Planning Intent Field */}
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Trip Stage <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Planning to Book', value: 'Planning a trip' },
                  { label: 'Just Looking', value: 'Just looking at options' },
                ].map((item) => {
                  const isSelected = planning_intent === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => dispatch(setPlanningIntent({ instanceId, value: item.value }))}
                      className={`h-10.5 rounded-xl border text-xs sm:text-sm font-extrabold transition-all flex items-center justify-center cursor-pointer shadow-xs ${
                        isSelected
                          ? 'bg-[#0B3996] text-white border-[#0B3996] shadow-md ring-2 ring-[#0B3996]/20'
                          : 'bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Pickup Point Field */}
            {showPickupPointField && (
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Pickup Point <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <MapPin className="w-3.5 h-3.5" />
                  </div>
                  <select
                    value={pickupPoint}
                    onChange={(e) => setPickupPoint(e.target.value)}
                    className="w-full pl-8 pr-3 h-10.5 bg-gray-50 border border-gray-300 rounded-xl text-xs sm:text-sm text-gray-900 focus:bg-white focus:border-[#0B3996] focus:ring-2 focus:ring-[#0B3996]/20 transition-all outline-none font-medium cursor-pointer"
                  >
                    {PICKUP_POINT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Row 5: Adults Stepper [- 2 +] and Children Stepper [- 0 +] */}
            <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
              {/* Adults Stepper */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Adults <span className="text-gray-400 font-normal">(Min 2)</span>
                </label>
                <div className="flex items-center justify-between h-10.5 bg-gray-50 border border-gray-300 rounded-xl px-2">
                  <button
                    type="button"
                    onClick={handleDecrementAdults}
                    disabled={adults <= 2}
                    aria-label="Decrease Adults"
                    className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-extrabold text-sm text-gray-900 tracking-wide">
                    {adults}
                  </span>
                  <button
                    type="button"
                    onClick={handleIncrementAdults}
                    disabled={adults >= 20}
                    aria-label="Increase Adults"
                    className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Children Stepper */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Children <span className="text-gray-400 font-normal">(0-10)</span>
                </label>
                <div className="flex items-center justify-between h-10.5 bg-gray-50 border border-gray-300 rounded-xl px-2">
                  <button
                    type="button"
                    onClick={handleDecrementChildren}
                    disabled={children <= 0}
                    aria-label="Decrease Children"
                    className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-extrabold text-sm text-gray-900 tracking-wide">
                    {children}
                  </span>
                  <button
                    type="button"
                    onClick={handleIncrementChildren}
                    disabled={children >= 10}
                    aria-label="Increase Children"
                    className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Back + Submit Buttons */}
            <div className="grid grid-cols-3 gap-3 pt-1.5 sm:pt-2">
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  dispatch(setCurrentStep({ instanceId, value: 1 }));
                }}
                className="col-span-1 h-12 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 font-bold text-xs sm:text-sm rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>

              <button
                type="submit"
                disabled={loading}
                className="col-span-2 h-12 bg-[#FF4B00] hover:bg-[#e04200] text-white font-extrabold text-sm sm:text-base rounded-xl shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="text-xs sm:text-sm">Sending...</span>
                  </span>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>{submitButtonText}</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {/* Privacy Note */}
        <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-gray-500 pt-0.5">
          <Shield className="w-3.5 h-3.5 text-[#0B3996]" />
          <span>100% Privacy Protected • No Spam Guaranteed</span>
        </div>
      </form>
    </div>
  );
};
