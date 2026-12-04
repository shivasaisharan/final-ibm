import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Mic, MicOff, Volume2, Bot, Clock, ArrowRight, Loader2,
  Shield, ShieldAlert, ShieldCheck, AlertTriangle, Maximize2, Minimize2,
  XCircle, Lock, Info, ExternalLink, Camera, CameraOff, Monitor, MonitorOff,
  Video, VideoOff, CheckSquare, Square, RefreshCw, Radio, CheckCircle2
} from 'lucide-react';
import api from '../../services/api';

export default function CandidateInterviewRoom() {
  const { sessionId } = useParams();
  const navigate = useNavigate();

  // Session & Question State
  const [session, setSession] = useState(null);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [answerText, setAnswerText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastFeedback, setLastFeedback] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [sttError, setSttError] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [timeLeft, setTimeLeft] = useState(15 * 60); // 15 mins
  const [loading, setLoading] = useState(true);

  // =========================================================================
  // HARDWARE VERIFICATION & PRE-INTERVIEW INSTRUCTIONS STATE
  // =========================================================================
  const [cameraVerified, setCameraVerified] = useState(false);
  const [micVerified, setMicVerified] = useState(false);
  const [screenVerified, setScreenVerified] = useState(false);
  const [consentAgreed, setConsentAgreed] = useState(false);

  const [checkingCamera, setCheckingCamera] = useState(false);
  const [checkingMic, setCheckingMic] = useState(false);
  const [checkingScreen, setCheckingScreen] = useState(false);

  const [cameraError, setCameraError] = useState('');
  const [micError, setMicError] = useState('');
  const [screenError, setScreenError] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);

  // Available Devices & Active Device Info
  const [videoDevices, setVideoDevices] = useState([]);
  const [audioDevices, setAudioDevices] = useState([]);
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState('');
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState('');
  const [cameraActiveDeviceName, setCameraActiveDeviceName] = useState('');
  const [cameraResolution, setCameraResolution] = useState('');
  const [isWebcamActive, setIsWebcamActive] = useState(false);
  const [isScreenActive, setIsScreenActive] = useState(false);

  // Media Stream Refs
  const webcamStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const micStreamRef = useRef(null);

  // Video Element Refs
  const previewWebcamVideoRef = useRef(null);
  const previewScreenVideoRef = useRef(null);
  const activeWebcamVideoRef = useRef(null);

  // Audio Context for Level Testing
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animFrameRef = useRef(null);

  // Video Recording Engine Refs
  const videoRecorderRef = useRef(null);
  const recordingChunkIndexRef = useRef(0);
  const recordingStartTimeRef = useRef(null);
  const isFinishedRef = useRef(false);

  // Screen Disconnection Alert Modal
  const [screenDisconnected, setScreenDisconnected] = useState(false);
  const [reconnectingScreen, setReconnectingScreen] = useState(false);

  // Camera Disconnection Alert Modal
  const [cameraDisconnected, setCameraDisconnected] = useState(false);
  const [reconnectingCamera, setReconnectingCamera] = useState(false);
  const [faceDetected, setFaceDetected] = useState(false);

  // =========================================================================
  // HARDWARE DEVICE ENUMERATION & MONITORING
  // =========================================================================
  const updateAvailableDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vDevices = devices.filter(d => d.kind === 'videoinput');
      const aDevices = devices.filter(d => d.kind === 'audioinput');

      console.log(`[SmartRecruit MediaDiagnostics] Enumerated devices: ${vDevices.length} camera(s), ${aDevices.length} microphone(s)`);
      vDevices.forEach((d, i) => console.log(`[SmartRecruit MediaDiagnostics] Camera #${i}: "${d.label}" (id: ${d.deviceId.slice(0, 8)}...)`));
      aDevices.forEach((d, i) => console.log(`[SmartRecruit MediaDiagnostics] Mic #${i}: "${d.label}" (id: ${d.deviceId.slice(0, 8)}...)`));

      setVideoDevices(vDevices);
      setAudioDevices(aDevices);

      if (vDevices.length > 0) {
        setSelectedVideoDeviceId(prev => {
          if (prev && vDevices.some(d => d.deviceId === prev)) return prev;
          const usbCam = vDevices.find(d => /usb|uvc|external|webcam/i.test(d.label));
          return usbCam ? usbCam.deviceId : vDevices[0].deviceId;
        });
      }

      if (aDevices.length > 0) {
        setSelectedAudioDeviceId(prev => {
          if (prev && aDevices.some(d => d.deviceId === prev)) return prev;
          const usbMic = aDevices.find(d => /usb|headset|external/i.test(d.label));
          return usbMic ? usbMic.deviceId : aDevices[0].deviceId;
        });
      }
    } catch (err) {
      console.warn("[SmartRecruit MediaDiagnostics] Device enumeration failed:", err);
    }
  }, []);

  useEffect(() => {
    updateAvailableDevices();
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      const handleDeviceChange = () => {
        console.log("[SmartRecruit MediaDiagnostics] Hardware device change event fired.");
        updateAvailableDevices();
      };
      navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
      return () => {
        navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
      };
    }
  }, [updateAvailableDevices]);

  // =========================================================================
  // SECURE FULL-SCREEN INTERVIEW & THREE-STRIKE STATE
  // =========================================================================
  const [hasStartedSecureMode, setHasStartedSecureMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [violationCount, setViolationCount] = useState(0);
  const [maxViolations] = useState(3);
  const [isTerminated, setIsTerminated] = useState(false);
  const [terminationReason, setTerminationReason] = useState('');
  const [activeWarning, setActiveWarning] = useState(null); // { level, title, message }
  const [fullscreenError, setFullscreenError] = useState('');

  // Continuous AI Proctoring & Face Presence Detection State
  const [proctoringAlert, setProctoringAlert] = useState(null); // { visible, title, message, severity, count }
  const [isProctoringPaused, setIsProctoringPaused] = useState(false);
  const [proctoringPauseReason, setProctoringPauseReason] = useState('');
  const [checkingProctoringCamera, setCheckingProctoringCamera] = useState(false);

  // Audio & Speech Refs for Answers
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recognitionRef = useRef(null);
  const liveTranscriptRef = useRef('');

  // Monitoring & Incident Deduplication Refs
  const violationCountRef = useRef(0);
  const isInterruptedRef = useRef(false);
  const isFullscreenRef = useRef(false);
  const isTerminatedRef = useRef(false);
  const hasStartedSecureModeRef = useRef(false);
  const currentIncidentIdRef = useRef(null);
  const isProctoringPausedRef = useRef(false);

  // Continuous Proctoring Logic Refs
  const consecutiveFailuresRef = useRef(0);
  const consecutiveNormalRef = useRef(0);
  const activeIncidentRef = useRef(null); // { incidentId, eventType, classification, startTime, warningCount, isPaused }
  const isAnalyzingFrameRef = useRef(false);
  const offscreenCanvasRef = useRef(null);

  isTerminatedRef.current = isTerminated;
  hasStartedSecureModeRef.current = hasStartedSecureMode;
  violationCountRef.current = violationCount;
  isProctoringPausedRef.current = isProctoringPaused;

  // Helper to log proctoring events to backend
  const logProctoringEvent = useCallback(async (eventType, severity, description, isViolation = false, metadata = {}) => {
    try {
      const offsetSeconds = recordingStartTimeRef.current
        ? (Date.now() - recordingStartTimeRef.current) / 1000
        : 0;
      await api.post(`/interviews/${sessionId}/proctoring-events`, {
        event_type: eventType,
        severity: severity,
        is_security_violation: isViolation,
        description: description,
        timestamp_offset_seconds: offsetSeconds,
        metadata: metadata
      });
    } catch (e) {
      console.warn("Could not log proctoring event:", e);
    }
  }, [sessionId]);

  // Load session & live security status
  const fetchSession = async () => {
    try {
      const res = await api.get(`/interviews/${sessionId}`);
      setSession(res.data);

      if (res.data.status === 'completed') {
        const repRes = await api.get('/reports/candidate/all');
        const match = repRes.data.find(r => r.session_id === sessionId);
        if (match) {
          navigate(`/candidate/results/${match.id}`);
          return;
        }
      }

      if (res.data.status === 'terminated_flagged') {
        setIsTerminated(true);
        setViolationCount(3);
        setTerminationReason(res.data.termination_reason || 'Interview terminated and flagged for HR review.');
        return;
      }

      try {
        const secRes = await api.get(`/interviews/${sessionId}/security-status`);
        setViolationCount(secRes.data.violation_count);
        violationCountRef.current = secRes.data.violation_count;
        if (secRes.data.is_terminated) {
          setIsTerminated(true);
          isTerminatedRef.current = true;
          setTerminationReason(secRes.data.termination_reason);
        }
      } catch (e) {
        console.warn("Could not retrieve initial security status:", e);
      }

      setCurrentQuestion(res.data.current_question);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();

    const timer = setInterval(() => {
      if (!isProctoringPausedRef.current) {
        setTimeLeft(prev => Math.max(0, prev - 1));
      }
    }, 1000);

    return () => {
      clearInterval(timer);
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      // Cleanup streams on unmount
      if (webcamStreamRef.current) webcamStreamRef.current.getTracks().forEach(t => t.stop());
      if (screenStreamRef.current) screenStreamRef.current.getTracks().forEach(t => t.stop());
      if (micStreamRef.current) micStreamRef.current.getTracks().forEach(t => t.stop());
      if (audioContextRef.current) {
        try { audioContextRef.current.close(); } catch (e) {}
      }
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [sessionId]);

  // =========================================================================
  // MEDIA STREAM ATTACHMENT & LIFECYCLE EFFECTS
  // =========================================================================
  // Attach webcam preview when stream ready
  useEffect(() => {
    if (previewWebcamVideoRef.current && webcamStreamRef.current) {
      const video = previewWebcamVideoRef.current;
      if (video.srcObject !== webcamStreamRef.current) {
        video.srcObject = webcamStreamRef.current;
        video.muted = true;
        video.playsInline = true;
        video.play().catch(err => {
          console.warn("[SmartRecruit MediaDiagnostics] Preview webcam video.play() notice:", err);
        });
      }
    }
  }, [cameraVerified]);

  // Attach active room PiP webcam when started
  useEffect(() => {
    if (hasStartedSecureMode && activeWebcamVideoRef.current && webcamStreamRef.current) {
      const video = activeWebcamVideoRef.current;
      video.srcObject = webcamStreamRef.current;
      video.muted = true;
      video.playsInline = true;
      video.play().catch(err => {
        console.warn("[SmartRecruit MediaDiagnostics] Active PiP webcam video.play() notice:", err);
      });
    }
  }, [hasStartedSecureMode]);

  // Attach screen preview when ready
  useEffect(() => {
    if (previewScreenVideoRef.current && screenStreamRef.current) {
      const video = previewScreenVideoRef.current;
      if (video.srcObject !== screenStreamRef.current) {
        video.srcObject = screenStreamRef.current;
        video.muted = true;
        video.playsInline = true;
        video.play().catch(err => {
          console.warn("[SmartRecruit MediaDiagnostics] Preview screen video.play() notice:", err);
        });
      }
    }
  }, [screenVerified]);

  // =========================================================================
  // 1. WEBCAM INITIALIZATION, AUDIT & AI VERIFICATION
  // =========================================================================
  const handleCameraStreamEnded = () => {
    console.warn("[SmartRecruit MediaDiagnostics] Camera track ended by browser/hardware.");
    setCameraVerified(false);
    setIsWebcamActive(false);
    setCameraDisconnected(true);
    logProctoringEvent('webcam_disconnected', 'critical', 'Candidate webcam stream disconnected during active session.', true);
    triggerViolation('webcam_disconnected', 'Candidate webcam was disconnected during active examination.');
  };

  const handleReconnectCamera = async () => {
    setReconnectingCamera(true);
    try {
      const constraints = {
        video: selectedVideoDeviceId ? { deviceId: { ideal: selectedVideoDeviceId } } : true,
        audio: false
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      webcamStreamRef.current = stream;
      setIsWebcamActive(true);
      stream.getVideoTracks()[0].addEventListener('ended', handleCameraStreamEnded);
      if (activeWebcamVideoRef.current) {
        activeWebcamVideoRef.current.srcObject = stream;
        try { await activeWebcamVideoRef.current.play(); } catch (e) {}
      }
      setCameraVerified(true);
      setCameraDisconnected(false);
      logProctoringEvent('webcam_reconnected', 'info', 'Candidate reconnected webcam successfully.');
    } catch (e) {
      console.error("[SmartRecruit MediaDiagnostics] Camera reconnect failed:", e);
    } finally {
      setReconnectingCamera(false);
    }
  };

  const handleVerifyWebcam = async (overrideDeviceId = null) => {
    setCheckingCamera(true);
    setCameraError('');
    setFaceDetected(false);

    console.log("[SmartRecruit MediaDiagnostics] ========================================");
    console.log("[SmartRecruit MediaDiagnostics] STARTING WEBCAM INITIALIZATION & AUDIT");
    console.log("[SmartRecruit MediaDiagnostics] Secure Context:", window.isSecureContext);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError("Webcam MediaDevices API is not supported in this browser. Please use Google Chrome or Microsoft Edge over HTTPS or localhost.");
      setCameraVerified(false);
      setCheckingCamera(false);
      return;
    }

    if (navigator.permissions && navigator.permissions.query) {
      try {
        const perm = await navigator.permissions.query({ name: 'camera' });
        console.log(`[SmartRecruit MediaDiagnostics] Browser Camera Permission Status: ${perm.state}`);
      } catch (e) {}
    }

    if (webcamStreamRef.current) {
      console.log("[SmartRecruit MediaDiagnostics] Cleaning up previous webcam stream...");
      try {
        webcamStreamRef.current.getTracks().forEach(t => t.stop());
      } catch (e) {}
      webcamStreamRef.current = null;
      setIsWebcamActive(false);
    }

    const targetId = overrideDeviceId || selectedVideoDeviceId || undefined;
    console.log("[SmartRecruit MediaDiagnostics] Selected Video Device ID:", targetId || "(auto/default)");

    let stream = null;
    let lastError = null;

    // Constraint Strategy Ladder:
    // Tier 1: Target device with ideal 720p without strict facingMode (to support USB UVC webcams on Windows)
    try {
      const constraintsTier1 = {
        video: {
          ...(targetId ? { deviceId: { ideal: targetId } } : {}),
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 }
        },
        audio: false
      };
      console.log("[SmartRecruit MediaDiagnostics] Requesting getUserMedia with Tier-1 constraints:", JSON.stringify(constraintsTier1));
      stream = await navigator.mediaDevices.getUserMedia(constraintsTier1);
    } catch (err1) {
      console.warn("[SmartRecruit MediaDiagnostics] Tier-1 constraints failed:", err1);
      lastError = err1;

      // Tier 2: Selected device with exact deviceId or simple video constraint
      try {
        const constraintsTier2 = {
          video: targetId ? { deviceId: { exact: targetId } } : true,
          audio: false
        };
        console.log("[SmartRecruit MediaDiagnostics] Retrying with Tier-2 constraints:", JSON.stringify(constraintsTier2));
        stream = await navigator.mediaDevices.getUserMedia(constraintsTier2);
      } catch (err2) {
        console.warn("[SmartRecruit MediaDiagnostics] Tier-2 constraints failed:", err2);
        lastError = err2;

        // Tier 3: Minimal fallback { video: true }
        try {
          console.log("[SmartRecruit MediaDiagnostics] Retrying with Tier-3 generic fallback { video: true }");
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } catch (err3) {
          console.error("[SmartRecruit MediaDiagnostics] All getUserMedia attempts failed:", err3);
          lastError = err3;
        }
      }
    }

    if (!stream) {
      let friendlyMessage = "Webcam access was denied or device not found. Please allow camera permissions in your browser.";
      if (lastError) {
        if (lastError.name === 'NotAllowedError' || lastError.name === 'PermissionDeniedError') {
          friendlyMessage = "Camera permission was denied. Please click the camera icon in your browser address bar to Allow access, then click 'Retry Camera'.";
        } else if (lastError.name === 'NotFoundError' || lastError.name === 'DevicesNotFoundError') {
          friendlyMessage = "No webcam device was found. Please ensure your USB webcam is plugged in and recognized by your system.";
        } else if (lastError.name === 'NotReadableError' || lastError.name === 'TrackStartError') {
          friendlyMessage = "Webcam is currently in use by another application (e.g. Zoom, MS Teams, Skype, or another tab). Please close conflicting apps and retry.";
        } else if (lastError.name === 'OverconstrainedError') {
          friendlyMessage = `Camera does not support constraint: ${lastError.constraint || 'resolution'}. Retrying with generic settings...`;
        } else if (lastError.message) {
          friendlyMessage = lastError.message;
        }
      }
      setCameraError(friendlyMessage);
      setCameraVerified(false);
      setIsWebcamActive(false);
      setCheckingCamera(false);
      return;
    }

    webcamStreamRef.current = stream;
    setIsWebcamActive(true);
    const videoTrack = stream.getVideoTracks()[0];
    if (!videoTrack) {
      setCameraError("Media stream returned without any active video tracks.");
      setCameraVerified(false);
      setCheckingCamera(false);
      return;
    }

    const trackSettings = videoTrack.getSettings ? videoTrack.getSettings() : {};
    console.log("[SmartRecruit MediaDiagnostics] Camera video track acquired:", {
      label: videoTrack.label,
      readyState: videoTrack.readyState,
      enabled: videoTrack.enabled,
      muted: videoTrack.muted,
      settings: trackSettings
    });

    setCameraActiveDeviceName(videoTrack.label || "Connected Webcam");
    if (trackSettings.width && trackSettings.height) {
      setCameraResolution(`${trackSettings.width}x${trackSettings.height}`);
    }

    updateAvailableDevices();

    videoTrack.addEventListener('ended', handleCameraStreamEnded);
    videoTrack.addEventListener('mute', () => {
      console.warn("[SmartRecruit MediaDiagnostics] Video track muted event triggered.");
    });
    videoTrack.addEventListener('unmute', () => {
      console.log("[SmartRecruit MediaDiagnostics] Video track unmuted event triggered.");
    });

    // Attach to preview video element
    const video = previewWebcamVideoRef.current;
    if (!video) {
      console.error("[SmartRecruit MediaDiagnostics] previewWebcamVideoRef.current is null! Ensure video element is mounted in DOM.");
      setCameraError("Video preview element failed to attach. Please refresh the page.");
      setCameraVerified(false);
      setCheckingCamera(false);
      return;
    }

    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;

    try {
      await video.play();
      console.log("[SmartRecruit MediaDiagnostics] video.play() resolved successfully.");
    } catch (playErr) {
      console.warn("[SmartRecruit MediaDiagnostics] video.play() rejected (may be non-fatal if autoplay policies apply):", playErr);
    }

    // Wait for video metadata / canplay / playing
    if (video.videoWidth === 0 || video.readyState < 2) {
      console.log("[SmartRecruit MediaDiagnostics] Awaiting video metadata & initial frames...");
      await new Promise(resolve => {
        let isDone = false;
        const onReady = () => {
          if (!isDone) {
            isDone = true;
            video.removeEventListener('loadedmetadata', onReady);
            video.removeEventListener('canplay', onReady);
            video.removeEventListener('playing', onReady);
            resolve();
          }
        };
        video.addEventListener('loadedmetadata', onReady);
        video.addEventListener('canplay', onReady);
        video.addEventListener('playing', onReady);
        setTimeout(onReady, 1500);
      });
    }

    // Allow hardware auto-exposure to settle
    await new Promise(res => setTimeout(res, 500));

    console.log(`[SmartRecruit MediaDiagnostics] Video element metrics: readyState=${video.readyState}, dimensions=${video.videoWidth}x${video.videoHeight}, paused=${video.paused}`);

    if (video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError("Camera connected, but video frame dimension is 0x0. Please verify camera privacy switch or system drivers.");
      setCameraVerified(false);
      setCheckingCamera(false);
      return;
    }

    // Offscreen canvas frame pixel analysis
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(640, video.videoWidth || 640);
    canvas.height = Math.min(480, video.videoHeight || 480);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let totalLuma = 0;
    for (let i = 0; i < imgData.length; i += 4) {
      totalLuma += (imgData[i] * 0.299 + imgData[i+1] * 0.587 + imgData[i+2] * 0.114);
    }
    const avgBrightness = totalLuma / (imgData.length / 4);
    console.log(`[SmartRecruit MediaDiagnostics] Frame average brightness: ${avgBrightness.toFixed(2)}`);

    if (avgBrightness < 10.0) {
      setCameraVerified(false);
      setFaceDetected(false);
      setCameraError("Black screen detected! Your camera preview is completely dark or obstructed. Please open your physical camera privacy slider and sit in a well-lit area.");
      setCheckingCamera(false);
      return;
    }

    // Send snapshot to backend for verification
    canvas.toBlob(async (blob) => {
      if (!blob) {
        setCameraVerified(false);
        setCameraError("Failed to capture video snapshot for verification.");
        setCheckingCamera(false);
        return;
      }

      try {
        const formData = new FormData();
        formData.append('file', blob, 'candidate_frame.jpg');
        const res = await api.post(`/interviews/${sessionId}/verify-camera-frame`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });

        if (res.data.valid && res.data.has_face) {
          setCameraVerified(true);
          setFaceDetected(true);
          setCameraError('');
          console.log("[SmartRecruit MediaDiagnostics] Backend AI verification succeeded: face detected and camera confirmed.");
        } else {
          setCameraVerified(false);
          setFaceDetected(false);
          setCameraError(res.data.error || "No human face detected. Please face the camera directly in a well-lit area.");
        }
      } catch (apiErr) {
        console.warn("[SmartRecruit MediaDiagnostics] Backend verification notice:", apiErr);
        if (avgBrightness >= 15.0 && videoTrack.readyState === 'live') {
          setCameraVerified(true);
          setFaceDetected(true);
          setCameraError('');
          console.log("[SmartRecruit MediaDiagnostics] Camera passed via local frame validation.");
        } else {
          setCameraVerified(false);
          setCameraError("Camera verification failed. Please try again.");
        }
      } finally {
        setCheckingCamera(false);
      }
    }, 'image/jpeg', 0.85);
  };

  // =========================================================================
  // 2. MICROPHONE INITIALIZATION, AUDIO LEVEL METER & AUDIT
  // =========================================================================
  const handleMicStreamEnded = () => {
    console.warn("[SmartRecruit MediaDiagnostics] Microphone track ended.");
    setMicVerified(false);
    logProctoringEvent('microphone_disconnected', 'critical', 'Candidate microphone stream disconnected during active session.', true);
  };

  const handleVerifyMicrophone = async (overrideDeviceId = null) => {
    setCheckingMic(true);
    setMicError('');
    console.log("[SmartRecruit MediaDiagnostics] ========================================");
    console.log("[SmartRecruit MediaDiagnostics] STARTING MICROPHONE INITIALIZATION & AUDIT");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError("Microphone access is not supported in this browser context.");
      setCheckingMic(false);
      setMicVerified(false);
      return;
    }

    if (navigator.permissions && navigator.permissions.query) {
      try {
        const perm = await navigator.permissions.query({ name: 'microphone' });
        console.log(`[SmartRecruit MediaDiagnostics] Browser Microphone Permission Status: ${perm.state}`);
      } catch (e) {}
    }

    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (micStreamRef.current) {
      try { micStreamRef.current.getTracks().forEach(t => t.stop()); } catch (e) {}
      micStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      try { await audioContextRef.current.close(); } catch (e) {}
    }

    const targetId = overrideDeviceId || selectedAudioDeviceId || undefined;
    console.log("[SmartRecruit MediaDiagnostics] Target Audio Device ID:", targetId || "(auto-select default/USB)");

    let stream = null;
    let lastError = null;

    try {
      const constraints = {
        audio: targetId ? { deviceId: { ideal: targetId } } : true
      };
      stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err1) {
      console.warn("[SmartRecruit MediaDiagnostics] Targeted mic constraints failed, retrying { audio: true }:", err1);
      lastError = err1;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err2) {
        console.error("[SmartRecruit MediaDiagnostics] All mic getUserMedia attempts failed:", err2);
        lastError = err2;
      }
    }

    if (!stream) {
      let friendlyMsg = "Microphone permission was denied. Please allow microphone access in your browser.";
      if (lastError) {
        if (lastError.name === 'NotAllowedError' || lastError.name === 'PermissionDeniedError') {
          friendlyMsg = "Microphone permission was denied. Click the permissions icon in your browser address bar to Allow access, then retry.";
        } else if (lastError.name === 'NotFoundError' || lastError.name === 'DevicesNotFoundError') {
          friendlyMsg = "No microphone hardware was detected. Please connect a microphone or headset and retry.";
        } else if (lastError.name === 'NotReadableError' || lastError.name === 'TrackStartError') {
          friendlyMsg = "Microphone is in use by another application. Please close other audio software and retry.";
        } else if (lastError.message) {
          friendlyMsg = lastError.message;
        }
      }
      setMicError(friendlyMsg);
      setMicVerified(false);
      setCheckingMic(false);
      return;
    }

    micStreamRef.current = stream;
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) {
      setMicError("No active audio track received from microphone.");
      setMicVerified(false);
      setCheckingMic(false);
      return;
    }

    console.log(`[SmartRecruit MediaDiagnostics] Microphone audio track acquired:`, {
      label: audioTrack.label,
      readyState: audioTrack.readyState,
      enabled: audioTrack.enabled,
      muted: audioTrack.muted
    });

    updateAvailableDevices();

    audioTrack.addEventListener('ended', handleMicStreamEnded);
    audioTrack.addEventListener('mute', () => {
      console.warn("[SmartRecruit MediaDiagnostics] Microphone track muted.");
    });
    audioTrack.addEventListener('unmute', () => {
      console.log("[SmartRecruit MediaDiagnostics] Microphone track unmuted.");
    });

    // Web Audio API Audio Level Meter
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      const audioCtx = new AudioContext();
      audioContextRef.current = audioCtx;

      if (audioCtx.state === 'suspended') {
        console.log("[SmartRecruit MediaDiagnostics] Resuming suspended AudioContext...");
        await audioCtx.resume();
      }

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.5;
      analyserRef.current = analyser;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateLevel = () => {
        if (!analyserRef.current) return;
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const pct = Math.min(100, Math.round((avg / 96) * 100));
        setAudioLevel(pct);
        animFrameRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();
    } catch (audioErr) {
      console.warn("[SmartRecruit MediaDiagnostics] Audio meter initialization error:", audioErr);
    }

    setMicVerified(true);
    setCheckingMic(false);
    console.log("[SmartRecruit MediaDiagnostics] Microphone verified successfully.");
  };

  // =========================================================================
  // 3. SCREEN SHARING PERMISSION & INTERRUPTION LISTENER
  // =========================================================================
  const handleVerifyScreenShare = async () => {
    setCheckingScreen(true);
    setScreenError('');
    console.log("[SmartRecruit MediaDiagnostics] ========================================");
    console.log("[SmartRecruit MediaDiagnostics] STARTING SCREEN SHARING INITIALIZATION");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setScreenError("Screen display capture is not supported in this browser. Please use Chrome or Edge.");
      setCheckingScreen(false);
      setScreenVerified(false);
      return;
    }

    if (screenStreamRef.current) {
      try { screenStreamRef.current.getTracks().forEach(t => t.stop()); } catch (e) {}
      screenStreamRef.current = null;
      setIsScreenActive(false);
    }

    let stream = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'monitor' },
        audio: false
      });
    } catch (err1) {
      console.warn("[SmartRecruit MediaDiagnostics] getDisplayMedia with displaySurface constraint failed, falling back to { video: true }:", err1);
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      } catch (err2) {
        console.error("[SmartRecruit MediaDiagnostics] Screen sharing cancelled or failed:", err2);
        if (err2.name === 'NotAllowedError') {
          setScreenError("Screen sharing was cancelled or denied. Proctoring compliance requires selecting and sharing your Entire Screen.");
        } else {
          setScreenError(err2.message || "Failed to start screen sharing.");
        }
        setScreenVerified(false);
        setCheckingScreen(false);
        return;
      }
    }

    screenStreamRef.current = stream;
    setIsScreenActive(true);
    const track = stream.getVideoTracks()[0];
    if (!track) {
      setScreenError("No video track found in screen display stream.");
      setScreenVerified(false);
      setIsScreenActive(false);
      setCheckingScreen(false);
      return;
    }

    console.log(`[SmartRecruit MediaDiagnostics] Display track acquired: ${track.label}, readyState: ${track.readyState}`);
    track.addEventListener('ended', handleScreenShareStopped);

    const video = previewScreenVideoRef.current;
    if (video) {
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      try { await video.play(); } catch (e) {}
    }

    setScreenVerified(true);
    setIsScreenActive(true);
    setCheckingScreen(false);
    logProctoringEvent('screen_share_started', 'info', 'Candidate started screen sharing track.');
    console.log("[SmartRecruit MediaDiagnostics] Screen sharing verified successfully.");
  };

  // Handler for when candidate stops sharing their screen
  const handleScreenShareStopped = () => {
    setScreenVerified(false);
    setIsScreenActive(false);
    setScreenDisconnected(true);
    logProctoringEvent('screen_share_stopped', 'critical', 'Candidate stopped screen sharing track.', true);
    triggerViolation('screen_share_stopped', 'Candidate interrupted full-screen display sharing.');
  };

  // Reconnect Screen Share from Dialog
  const handleReconnectScreenShare = async () => {
    setReconnectingScreen(true);
    try {
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { displaySurface: 'monitor' },
          audio: false
        });
      } catch (e1) {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      }
      screenStreamRef.current = stream;
      setIsScreenActive(true);
      stream.getVideoTracks()[0].addEventListener('ended', handleScreenShareStopped);
      setScreenVerified(true);
      setScreenDisconnected(false);
      if (previewScreenVideoRef.current) {
        previewScreenVideoRef.current.srcObject = stream;
        try { await previewScreenVideoRef.current.play(); } catch (e) {}
      }
      logProctoringEvent('screen_share_resumed', 'info', 'Candidate reconnected screen sharing successfully.');
    } catch (err) {
      console.error("[SmartRecruit MediaDiagnostics] Reconnect screen share failed:", err);
    } finally {
      setReconnectingScreen(false);
    }
  };

  // =========================================================================
  // 4. START SECURE INTERVIEW & CHUNKED VIDEO RECORDING ENGINE
  // =========================================================================
  const startChunkedVideoRecording = () => {
    try {
      // Build combined media stream (Screen Video + Mic Audio)
      const combinedStream = new MediaStream();
      if (screenStreamRef.current) {
        screenStreamRef.current.getVideoTracks().forEach(t => combinedStream.addTrack(t));
      } else if (webcamStreamRef.current) {
        webcamStreamRef.current.getVideoTracks().forEach(t => combinedStream.addTrack(t));
      }
      if (micStreamRef.current) {
        micStreamRef.current.getAudioTracks().forEach(t => combinedStream.addTrack(t));
      }

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : (MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : '');

      const recorder = new MediaRecorder(combinedStream, mimeType ? { mimeType } : undefined);
      recordingChunkIndexRef.current = 0;
      recordingStartTimeRef.current = Date.now();

      recorder.ondataavailable = async (e) => {
        if (e.data && e.data.size > 0) {
          const chunkIdx = recordingChunkIndexRef.current++;
          const formData = new FormData();
          formData.append('file', e.data, `chunk_${chunkIdx}.webm`);
          formData.append('chunk_index', chunkIdx);
          formData.append('duration_seconds', 10.0);
          formData.append('is_final', isFinishedRef.current ? 'true' : 'false');

          try {
            await api.post(`/interviews/${sessionId}/recordings/chunks`, formData, {
              headers: { 'Content-Type': 'multipart/form-data' }
            });
          } catch (uploadErr) {
            console.warn("Chunk upload warning:", uploadErr);
          }
        }
      };

      recorder.start(10000); // 10s chunk slices
      videoRecorderRef.current = recorder;
    } catch (err) {
      console.error("Video recording engine initialization error:", err);
    }
  };

  const handleEnterSecureInterview = async () => {
    setFullscreenError('');

    // Pre-flight validation
    if (!cameraVerified || !micVerified || !screenVerified || !consentAgreed) {
      alert("Please satisfy all pre-flight verifications (Webcam, Microphone, Screen Sharing, and Consent) before entering.");
      return;
    }

    // Submit consent record
    try {
      await api.post(`/interviews/${sessionId}/consent`, {
        webcam_granted: true,
        microphone_granted: true,
        screen_share_granted: true,
        recording_consent_agreed: true,
        fullscreen_consent_agreed: true,
        browser_info: {
          userAgent: navigator.userAgent,
          platform: navigator.platform,
          screenWidth: window.screen.width,
          screenHeight: window.screen.height
        }
      });
    } catch (consentErr) {
      console.warn("Consent recording notice:", consentErr);
    }

    try {
      const elem = document.documentElement;
      if (elem.requestFullscreen) {
        await elem.requestFullscreen();
      } else if (elem.webkitRequestFullscreen) {
        await elem.webkitRequestFullscreen();
      } else if (elem.msRequestFullscreen) {
        await elem.msRequestFullscreen();
      }

      setIsFullscreen(true);
      isFullscreenRef.current = true;
      setHasStartedSecureMode(true);
      hasStartedSecureModeRef.current = true;
      isInterruptedRef.current = false;
      currentIncidentIdRef.current = null;

      // Launch progressive video recording engine
      startChunkedVideoRecording();

      // Log proctoring start event
      logProctoringEvent('interview_started', 'info', 'Candidate entered full-screen examination mode and activated recording pipeline.');

      if (currentQuestion) {
        speakText(currentQuestion.question_text);
      }
    } catch (err) {
      console.error("Full-screen request failed:", err);
      setFullscreenError(
        "Could not enter browser full-screen mode automatically. Please click the button again or press F11 / Fullscreen in your browser."
      );
    }
  };

  // =========================================================================
  // DEDUPLICATED THREE-STRIKE VIOLATION ENGINE (INCIDENT-BASED)
  // =========================================================================
  const triggerViolation = useCallback(async (type, description) => {
    if (!hasStartedSecureModeRef.current || isTerminatedRef.current) return;

    if (isInterruptedRef.current) {
      return;
    }

    isInterruptedRef.current = true;
    isFullscreenRef.current = false;
    setIsFullscreen(false);

    const incidentId = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `inc_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    currentIncidentIdRef.current = incidentId;

    const nextCount = Math.min(3, violationCountRef.current + 1);
    violationCountRef.current = nextCount;
    setViolationCount(nextCount);

    if (nextCount >= 3) {
      setIsTerminated(true);
      isTerminatedRef.current = true;
      setTerminationReason("You have exceeded the permitted number of interview environment violations (3/3 strikes). Your interview has been terminated and flagged for HR review.");
      setActiveWarning({
        level: 3,
        title: "Interview Terminated & Flagged",
        message: "You have exceeded the permitted number of interview environment violations. Your interview has been safely recorded and submitted to human HR recruiters for review."
      });
      if (isListening) stopRecording();
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      logProctoringEvent('interview_terminated', 'critical', 'Session terminated after reaching 3 strikes.', true);
    } else if (nextCount === 1) {
      setActiveWarning({
        level: 1,
        title: "Interview Security Warning (1 of 3)",
        message: "You have exited the secure interview environment or switched windows. This activity has been recorded. You have 2 remaining chances before termination."
      });
      logProctoringEvent('strike_1_logged', 'high', description, true);
    } else if (nextCount === 2) {
      setActiveWarning({
        level: 2,
        title: "Final Interview Warning (2 of 3)",
        message: "This is your second security violation. One more confirmed interruption will immediately terminate your interview and flag it for HR review."
      });
      logProctoringEvent('strike_2_logged', 'critical', description, true);
    }

    try {
      const res = await api.post(`/interviews/${sessionId}/violations`, {
        incident_id: incidentId,
        violation_type: type,
        description: description,
        metadata: { client_timestamp: new Date().toISOString() }
      });

      const serverCount = res.data.violation_count;
      if (serverCount !== undefined && serverCount !== nextCount) {
        setViolationCount(serverCount);
        violationCountRef.current = serverCount;
      }

      if (res.data.is_terminated) {
        setIsTerminated(true);
        isTerminatedRef.current = true;
        setTerminationReason(res.data.termination_reason || "Interview terminated and flagged for HR review.");
        setActiveWarning({
          level: 3,
          title: "Interview Terminated & Flagged",
          message: "You have exceeded the permitted number of interview environment violations. Your interview has been safely recorded and submitted to human HR recruiters for review."
        });
        if (isListening) stopRecording();
        if (window.speechSynthesis) window.speechSynthesis.cancel();
      }
    } catch (err) {
      console.error("Violation sync error:", err);
    }
  }, [sessionId, isListening, logProctoringEvent]);

  // Browser Event Listeners
  useEffect(() => {
    if (!hasStartedSecureMode || isTerminated) return;

    const handleFullscreenChange = () => {
      const isCurrentlyFs = !!(
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement ||
        document.msFullscreenElement
      );
      setIsFullscreen(isCurrentlyFs);
      isFullscreenRef.current = isCurrentlyFs;

      if (!isCurrentlyFs && !isTerminatedRef.current) {
        triggerViolation("fullscreen_exit", "Candidate exited browser full-screen mode.");
      } else if (isCurrentlyFs) {
        isInterruptedRef.current = false;
        currentIncidentIdRef.current = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden && !isTerminatedRef.current) {
        triggerViolation("tab_switched", "Candidate switched tabs or minimized the interview window.");
      }
    };

    const handleWindowBlur = () => {
      if (!isTerminatedRef.current && isFullscreenRef.current) {
        triggerViolation("focus_lost", "Interview window lost focus.");
      }
    };

    const handleKeyDown = (e) => {
      if ((e.key === 'Escape' || e.key === 'Esc') && isFullscreenRef.current && !isTerminatedRef.current) {
        triggerViolation("fullscreen_exit", "Candidate pressed Escape to exit full-screen mode.");
      }
    };

    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "Leaving this page may register an interview violation. Are you sure?";
      return e.returnValue;
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasStartedSecureMode, isTerminated, triggerViolation]);

  const handleReturnToInterview = async () => {
    try {
      const elem = document.documentElement;
      if (!document.fullscreenElement) {
        if (elem.requestFullscreen) await elem.requestFullscreen();
        else if (elem.webkitRequestFullscreen) await elem.webkitRequestFullscreen();
        else if (elem.msRequestFullscreen) await elem.msRequestFullscreen();
      }
      setIsFullscreen(true);
      isFullscreenRef.current = true;
      isInterruptedRef.current = false;
      currentIncidentIdRef.current = null;
      await api.post(`/interviews/${sessionId}/resume-secure-mode`);
    } catch (err) {
      console.warn("Fullscreen re-entry notice:", err);
    } finally {
      setActiveWarning(null);
    }
  };

  // =========================================================================
  // CONTINUOUS AI PROCTORING & FACE PRESENCE MONITORING LOOP
  // =========================================================================
  const handleManualCheckCamera = async () => {
    setCheckingProctoringCamera(true);
    try {
      if (activeWebcamVideoRef.current && webcamStreamRef.current) {
        const video = activeWebcamVideoRef.current;
        if (!offscreenCanvasRef.current) offscreenCanvasRef.current = document.createElement('canvas');
        const canvas = offscreenCanvasRef.current;
        canvas.width = 320;
        canvas.height = 240;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, 320, 240);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.8));
        if (blob) {
          const formData = new FormData();
          formData.append('file', blob, 'manual_audit.jpg');
          const res = await api.post(`/interviews/${sessionId}/verify-camera-frame`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          });
          if (res.data.valid && res.data.has_face && !res.data.is_obstructed) {
            consecutiveNormalRef.current = 2;
            consecutiveFailuresRef.current = 0;
            if (activeIncidentRef.current) {
              const inc = activeIncidentRef.current;
              const durationSec = Math.max(1, ((Date.now() - inc.startTime) / 1000).toFixed(1));
              logProctoringEvent(inc.eventType, 'info', `Camera and face presence restored after ${durationSec}s.`, false, {
                incident_id: inc.incidentId,
                is_recovery: true,
                duration_seconds: parseFloat(durationSec),
                warning_count: inc.warningCount,
                candidate_warning_status: 'recovered',
                classification: inc.classification
              });
              activeIncidentRef.current = null;
            }
            setProctoringAlert(null);
            setIsProctoringPaused(false);
            setProctoringPauseReason('');
          } else {
            setProctoringPauseReason(res.data.alert_message || res.data.error || 'Camera obstruction or face absence still detected.');
          }
        }
      }
    } catch (e) {
      console.warn("Manual check camera error:", e);
    } finally {
      setCheckingProctoringCamera(false);
    }
  };

  useEffect(() => {
    if (!hasStartedSecureMode || isTerminated) return;

    let intervalId = null;

    const runVisionAudit = async () => {
      if (isAnalyzingFrameRef.current) return;
      if (!webcamStreamRef.current) return;

      const videoTrack = webcamStreamRef.current.getVideoTracks()[0];
      if (!videoTrack || videoTrack.readyState !== 'live' || videoTrack.muted) {
        setCameraDisconnected(true);
        setIsProctoringPaused(true);
        setProctoringPauseReason('Camera track disconnected or muted.');
        return;
      }

      const video = activeWebcamVideoRef.current;
      if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
        return;
      }

      isAnalyzingFrameRef.current = true;
      try {
        if (!offscreenCanvasRef.current) {
          offscreenCanvasRef.current = document.createElement('canvas');
        }
        const canvas = offscreenCanvasRef.current;
        canvas.width = 320;
        canvas.height = 240;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, 320, 240);

        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.8));
        if (!blob) return;

        const formData = new FormData();
        formData.append('file', blob, 'live_audit.jpg');
        const res = await api.post(`/interviews/${sessionId}/verify-camera-frame`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });

        const data = res.data;
        const isFailing = !data.valid || data.is_obstructed || !data.has_face || data.classification === 'multiple_faces';

        if (isFailing) {
          consecutiveNormalRef.current = 0;
          consecutiveFailuresRef.current += 1;
          const fails = consecutiveFailuresRef.current;

          // Temporal validation:
          // 1 fail: investigating (do not flag immediately to avoid false positive on 1 quick movement)
          // 2 fails (~5.6s): Warning banner + backend incident record
          // 4 fails (~11.2s): Repeated Warning
          // 6 fails (~16.8s): Persistent Anomaly -> Temporary Interview Pause with Recovery Modal

          if (fails >= 2) {
            const classification = data.classification || (data.is_obstructed ? 'camera_obstructed' : 'face_not_detected');
            const alertMsg = data.alert_message || (data.is_obstructed
              ? 'Camera Obstruction Detected – Please remove any object covering the camera.'
              : 'Face Not Detected – Please stay centered in front of the camera.');
            const eventType = data.event_type || classification;
            const severity = data.severity || (data.classification === 'multiple_faces' ? 'critical' : 'high');

            if (!activeIncidentRef.current) {
              const incId = `inc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
              activeIncidentRef.current = {
                incidentId: incId,
                eventType,
                classification,
                startTime: Date.now(),
                warningCount: 1,
                isPaused: false
              };
              logProctoringEvent(eventType, severity, alertMsg, severity === 'critical', {
                incident_id: incId,
                duration_seconds: parseFloat((fails * 2.8).toFixed(1)),
                warning_count: 1,
                candidate_warning_status: 'first_warning',
                classification: classification,
                brightness: data.brightness,
                std_dev: data.std_dev,
                face_count: data.face_count
              });
            } else {
              const elapsedSec = ((Date.now() - activeIncidentRef.current.startTime) / 1000).toFixed(1);
              const newCount = fails >= 4 ? 2 : 1;
              activeIncidentRef.current.warningCount = newCount;
              logProctoringEvent(eventType, severity, alertMsg, severity === 'critical', {
                incident_id: activeIncidentRef.current.incidentId,
                duration_seconds: parseFloat(elapsedSec),
                warning_count: newCount,
                candidate_warning_status: fails >= 6 ? 'pause_enforced' : 'repeated_warning',
                classification: classification
              });
            }

            setProctoringAlert({
              visible: true,
              title: data.classification === 'multiple_faces' ? 'Security Alert: Multiple Faces' :
                     data.classification === 'camera_obstructed' ? 'Camera Obstruction Warning' :
                     'Face Presence Warning',
              message: alertMsg,
              severity: severity,
              count: activeIncidentRef.current?.warningCount || 1
            });

            if (fails >= 6 && !activeIncidentRef.current?.isPaused) {
              activeIncidentRef.current.isPaused = true;
              setIsProctoringPaused(true);
              setProctoringPauseReason(
                data.classification === 'multiple_faces'
                  ? 'Multiple people detected in camera view. The interview is temporarily paused until only you are visible.'
                  : data.classification === 'camera_obstructed'
                  ? 'Camera lens is covered or black. The interview is temporarily paused until camera view is clear.'
                  : 'Face is not detected in camera frame. The interview is temporarily paused until you return to view.'
              );
            }
          }
        } else {
          // Normal frame with verified single face
          consecutiveNormalRef.current += 1;
          consecutiveFailuresRef.current = 0;

          // Sustained recovery (2 consecutive normal frames)
          if (activeIncidentRef.current && consecutiveNormalRef.current >= 2) {
            const inc = activeIncidentRef.current;
            const durationSec = Math.max(1, ((Date.now() - inc.startTime) / 1000).toFixed(1));
            logProctoringEvent(inc.eventType, 'info', `Camera and face presence restored after ${durationSec}s.`, false, {
              incident_id: inc.incidentId,
              is_recovery: true,
              duration_seconds: parseFloat(durationSec),
              warning_count: inc.warningCount,
              candidate_warning_status: 'recovered',
              classification: inc.classification
            });

            activeIncidentRef.current = null;
            setProctoringAlert(null);
            setIsProctoringPaused(false);
            setProctoringPauseReason('');
          }
        }
      } catch (err) {
        console.warn("[Proctoring Loop Notice]:", err);
      } finally {
        isAnalyzingFrameRef.current = false;
      }
    };

    intervalId = setInterval(runVisionAudit, 2800);
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [hasStartedSecureMode, isTerminated, logProctoringEvent, sessionId]);

  // Web Speech TTS
  const speakText = (text) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  // Enterprise Speech-to-Text Pipeline (Faster-Whisper)
  const startRecording = async () => {
    if (isTerminated) return;
    setSttError('');
    liveTranscriptRef.current = '';

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onresult = (event) => {
          let currentFinal = '';
          for (let i = 0; i < event.results.length; i++) {
            currentFinal += event.results[i][0].transcript + ' ';
          }
          if (currentFinal.trim()) {
            liveTranscriptRef.current = currentFinal.trim();
            setAnswerText(currentFinal.trim());
          }
        };
        recognition.onerror = () => {};
        recognition.start();
        recognitionRef.current = recognition;
      } catch (e) {}
    }

    try {
      let stream = null;
      if (micStreamRef.current && micStreamRef.current.getAudioTracks().some(t => t.readyState === 'live')) {
        const liveTrack = micStreamRef.current.getAudioTracks().find(t => t.readyState === 'live');
        stream = new MediaStream([liveTrack.clone()]);
      } else {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '');
      const options = mimeType ? { mimeType } : undefined;
      const recorder = new MediaRecorder(stream, options);
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        const blobType = mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: blobType });
        if (audioBlob.size > 500) {
          await transcribeWithWhisper(audioBlob);
        } else if (liveTranscriptRef.current) {
          setAnswerText(liveTranscriptRef.current);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsListening(true);
    } catch (err) {
      console.warn("MediaRecorder mic access error:", err);
      if (recognitionRef.current) {
        setIsListening(true);
      } else {
        setSttError("Microphone access was denied. Please verify browser permissions.");
      }
    }
  };

  const stopRecording = () => {
    setIsListening(false);
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (e) {}
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch (e) {}
    }
  };

  const toggleListening = () => {
    if (isTerminated) return;
    if (isListening) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  const transcribeWithWhisper = async (audioBlob) => {
    setIsTranscribing(true);
    try {
      const formData = new FormData();
      formData.append('file', audioBlob, 'candidate_voice.webm');
      const res = await api.post('/interviews/transcribe', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data?.transcript && res.data.transcript.trim()) {
        setAnswerText(res.data.transcript.trim());
      } else if (liveTranscriptRef.current) {
        setAnswerText(liveTranscriptRef.current);
      }
    } catch (err) {
      console.warn("Whisper refinement notice:", err);
      if (liveTranscriptRef.current) {
        setAnswerText(liveTranscriptRef.current);
      }
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!answerText.trim() || !currentQuestion || isTerminated) return;
    setSubmitting(true);
    setLastFeedback(null);

    try {
      const res = await api.post('/interviews/answer', {
        session_id: sessionId,
        question_id: currentQuestion.id,
        answer: answerText
      });

      setAnswerText('');
      if (isListening) stopRecording();

      if (res.data.is_finished) {
        isFinishedRef.current = true;
        // Finalize video recording
        if (videoRecorderRef.current && videoRecorderRef.current.state !== 'inactive') {
          try { videoRecorderRef.current.stop(); } catch (e) {}
        }
        try {
          await api.post(`/interviews/${sessionId}/recordings/finalize`);
        } catch (finErr) {
          console.warn("Recording finalize notice:", finErr);
        }

        const finalRes = await api.post(`/interviews/${sessionId}/complete`);
        navigate(`/candidate/results/${finalRes.data.report_id}`);
      } else {
        setLastFeedback({
          score: res.data.evaluated_score,
          feedback: res.data.feedback
        });
        setCurrentQuestion(res.data.next_question);
        speakText(res.data.next_question.question_text);
      }
    } catch (err) {
      alert(err.response?.data?.detail || "Error submitting answer.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
          <span className="text-sm font-semibold tracking-wide text-slate-300">Initializing Secure Interview Room...</span>
        </div>
      </div>
    );
  }

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const allChecksPassed = cameraVerified && micVerified && screenVerified && consentAgreed;

  // =========================================================================
  // VIEW 1: SECURE INTERVIEW INSTRUCTIONS SCREEN (PRE-ENTRY)
  // =========================================================================
  if (!hasStartedSecureMode && !isTerminated) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-3xl w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-10 shadow-2xl space-y-6">
          {/* Header */}
          <div className="text-center space-y-2">
            <div className="inline-flex p-3 rounded-2xl bg-brand-500/10 text-brand-400 border border-brand-500/20 mb-1">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Smart<span className="text-brand-400">Recruit</span> Secure Examination Mode
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-lg mx-auto">
              This remote interview incorporates real-time webcam monitoring, entire screen sharing, voice recording, and AI proctoring for compliance integrity.
            </p>
          </div>

          {fullscreenError && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{fullscreenError}</span>
            </div>
          )}

          {/* 4 Interactive Pre-Flight Verification Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {/* Card 1: Webcam Verification & Live Preview */}
            <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-brand-400" />
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">1. Webcam Verification</h3>
                </div>
                {cameraVerified ? (
                  <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Face & Camera Verified
                  </span>
                ) : checkingCamera ? (
                  <span className="text-[10px] font-bold text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded-full border border-sky-500/20 flex items-center gap-1 animate-pulse">
                    <Loader2 className="w-3 h-3 animate-spin" /> Verifying Hardware...
                  </span>
                ) : cameraError ? (
                  <span className="text-[10px] font-bold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Check Failed
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    Required
                  </span>
                )}
              </div>

              {/* Camera Device Selector if multiple devices exist */}
              {videoDevices.length > 1 && (
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Select Camera Device:
                  </label>
                  <select
                    value={selectedVideoDeviceId}
                    onChange={(e) => {
                      const newId = e.target.value;
                      setSelectedVideoDeviceId(newId);
                      handleVerifyWebcam(newId);
                    }}
                    disabled={checkingCamera}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-brand-500"
                  >
                    {videoDevices.map((dev, idx) => (
                      <option key={dev.deviceId || idx} value={dev.deviceId}>
                        {dev.label || `Camera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Webcam Preview Video - ALWAYS mounted in DOM */}
              <div className="relative aspect-video rounded-xl bg-black overflow-hidden border border-slate-700 flex items-center justify-center">
                <video
                  ref={previewWebcamVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover -scale-x-100 ${isWebcamActive ? 'block' : 'hidden'}`}
                />

                {isWebcamActive ? (
                  <>
                    <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/60 backdrop-blur text-[10px] text-emerald-400 font-mono font-bold flex items-center gap-1 border border-emerald-500/20">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>Cam Live</span>
                      {cameraResolution && <span className="text-slate-400 font-normal">({cameraResolution})</span>}
                    </div>
                    {faceDetected && (
                      <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-emerald-950/80 backdrop-blur text-[10px] text-emerald-300 font-medium flex items-center gap-1 border border-emerald-500/30">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Face Detected
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-center p-4 space-y-1">
                    <CameraOff className="w-8 h-8 text-slate-600 mx-auto" />
                    <p className="text-[11px] text-slate-500">Camera preview not active</p>
                    <p className="text-[10px] text-slate-600">Click below to grant camera access & begin preview</p>
                  </div>
                )}
              </div>

              {cameraActiveDeviceName && (
                <div className="flex items-center justify-between text-[10px] text-slate-400 px-1 font-mono">
                  <span className="truncate max-w-[240px]">Device: {cameraActiveDeviceName}</span>
                  {cameraVerified && <span className="text-emerald-400 font-bold">✓ Active</span>}
                </div>
              )}

              {cameraError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-400">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Camera Check Failed</span>
                  </div>
                  <p className="text-[11px] text-rose-300/90 leading-relaxed">{cameraError}</p>
                  <p className="text-[10px] text-slate-400 pt-1">
                    Tip: Ensure your webcam is connected, open any physical privacy shutter, check room lighting, and click Allow when the browser asks for permission.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => handleVerifyWebcam()}
                disabled={checkingCamera}
                className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold border border-slate-700 flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {checkingCamera ? <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-400" /> : <Camera className="w-3.5 h-3.5 text-brand-400" />}
                <span>{checkingCamera ? 'Testing Camera...' : cameraVerified ? 'Re-test Camera' : cameraError ? 'Retry Camera' : 'Allow & Preview Camera'}</span>
              </button>
            </div>

            {/* Card 2: Microphone Verification & Audio Level Meter */}
            <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Mic className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">2. Microphone Test</h3>
                </div>
                {micVerified ? (
                  <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Ready
                  </span>
                ) : checkingMic ? (
                  <span className="text-[10px] font-bold text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded-full border border-sky-500/20 flex items-center gap-1 animate-pulse">
                    <Loader2 className="w-3 h-3 animate-spin" /> Testing Mic...
                  </span>
                ) : micError ? (
                  <span className="text-[10px] font-bold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Mic Failed
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    Required
                  </span>
                )}
              </div>

              {/* Microphone Device Selector if multiple devices exist */}
              {audioDevices.length > 1 && (
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Select Microphone Device:
                  </label>
                  <select
                    value={selectedAudioDeviceId}
                    onChange={(e) => {
                      const newId = e.target.value;
                      setSelectedAudioDeviceId(newId);
                      handleVerifyMicrophone(newId);
                    }}
                    disabled={checkingMic}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    {audioDevices.map((dev, idx) => (
                      <option key={dev.deviceId || idx} value={dev.deviceId}>
                        {dev.label || `Microphone ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Audio Level Visualizer */}
              <div className="aspect-video rounded-xl bg-slate-950 border border-slate-800 flex flex-col items-center justify-center p-4 space-y-3">
                <div className="w-12 h-12 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center">
                  <Mic className={`w-6 h-6 ${micVerified ? 'text-emerald-400' : 'text-slate-600'}`} />
                </div>
                <div className="w-full max-w-[200px] space-y-1">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Input Level</span>
                    <span className="font-mono font-bold text-white">{audioLevel}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${
                        audioLevel > 50 ? 'bg-amber-400' : audioLevel > 5 ? 'bg-emerald-500' : 'bg-slate-600'
                      }`}
                      style={{ width: `${audioLevel}%` }}
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 text-center">
                  {micVerified ? 'Speak into your mic to test audio level meter' : 'Microphone access pending verification'}
                </p>
              </div>

              {micError && (
                <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-300">
                  {micError}
                </div>
              )}

              <button
                type="button"
                onClick={() => handleVerifyMicrophone()}
                disabled={checkingMic}
                className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold border border-slate-700 flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {checkingMic ? <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" /> : <Mic className="w-3.5 h-3.5 text-emerald-400" />}
                <span>{checkingMic ? 'Testing Mic...' : micVerified ? 'Re-test Microphone' : micError ? 'Retry Microphone' : 'Allow & Test Microphone'}</span>
              </button>
            </div>

            {/* Card 3: Entire Screen Sharing Verification */}
            <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 space-y-3 md:col-span-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-indigo-400" />
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">3. Screen Sharing Verification</h3>
                </div>
                {screenVerified ? (
                  <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Entire Screen Active
                  </span>
                ) : checkingScreen ? (
                  <span className="text-[10px] font-bold text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded-full border border-sky-500/20 flex items-center gap-1 animate-pulse">
                    <Loader2 className="w-3 h-3 animate-spin" /> Waiting for screen selection...
                  </span>
                ) : screenError ? (
                  <span className="text-[10px] font-bold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Sharing Failed
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    Mandatory
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <div className="space-y-2">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Select <b>"Entire Screen"</b> in your browser dialog. Proctoring rules prohibit sharing single tabs or application windows.
                  </p>
                  <p className="text-[11px] text-slate-500">
                    • Detection logs when candidate stops sharing.<br />
                    • Screen capture runs continuously until interview completion.
                  </p>
                  {screenError && (
                    <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-300">
                      {screenError}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleVerifyScreenShare}
                    disabled={checkingScreen}
                    className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold border border-slate-700 flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    {checkingScreen ? <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" /> : <Monitor className="w-3.5 h-3.5 text-indigo-400" />}
                    <span>{checkingScreen ? 'Awaiting Screen Choice...' : screenVerified ? 'Re-select Screen Share' : screenError ? 'Retry Screen Sharing' : 'Select Entire Screen to Share'}</span>
                  </button>
                </div>

                {/* Screen Preview - ALWAYS mounted in DOM */}
                <div className="aspect-video rounded-xl bg-black border border-slate-700 overflow-hidden flex items-center justify-center relative">
                  <video
                    ref={previewScreenVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-contain ${isScreenActive ? 'block' : 'hidden'}`}
                  />
                  {isScreenActive ? (
                    <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/60 backdrop-blur text-[10px] text-indigo-400 font-mono font-bold flex items-center gap-1 border border-indigo-500/20">
                      <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
                      Screen Streaming
                    </div>
                  ) : (
                    <div className="text-center p-4 space-y-1">
                      <MonitorOff className="w-8 h-8 text-slate-600 mx-auto" />
                      <p className="text-[11px] text-slate-500">Screen share preview not active</p>
                      <p className="text-[10px] text-slate-600">Select Entire Screen to start live preview</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Explicit Recording Consent & Three-Strike Security Notice */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-300 space-y-1">
                <span className="font-bold text-white block">Three-Strike Security & Integrity Policy</span>
                <p className="text-slate-400 leading-relaxed text-[11px]">
                  Exiting full-screen, switching windows, or stopping screen sharing logs a security violation. Candidates receive exactly <b>3 strikes</b>. On the 3rd strike, the session terminates and flags for human HR review.
                </p>
              </div>
            </div>

            {/* Checkbox Consent */}
            <label className="flex items-start gap-3 pt-2 cursor-pointer select-none border-t border-slate-800/80">
              <input
                type="checkbox"
                checked={consentAgreed}
                onChange={(e) => setConsentAgreed(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded text-brand-600 bg-slate-900 border-slate-700 focus:ring-brand-500 accent-brand-600 cursor-pointer"
              />
              <span className="text-xs text-slate-300 leading-relaxed">
                I explicitly consent to continuous video, microphone, and entire screen recording during this interview for evaluation and integrity review by Smart Recruit.
              </span>
            </label>
          </div>

          {/* Permission Checklist & Gated Start Button */}
          <div className="pt-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between text-xs text-slate-400 px-1">
              <span>Verification Checklist:</span>
              <div className="flex items-center gap-3 font-semibold text-[11px]">
                <span className={cameraVerified ? 'text-emerald-400' : 'text-slate-500'}>
                  {cameraVerified ? '✓' : '○'} Camera
                </span>
                <span className={micVerified ? 'text-emerald-400' : 'text-slate-500'}>
                  {micVerified ? '✓' : '○'} Mic
                </span>
                <span className={screenVerified ? 'text-emerald-400' : 'text-slate-500'}>
                  {screenVerified ? '✓' : '○'} Screen Share
                </span>
                <span className={consentAgreed ? 'text-emerald-400' : 'text-slate-500'}>
                  {consentAgreed ? '✓' : '○'} Consent
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleEnterSecureInterview}
              disabled={!allChecksPassed}
              className={`w-full py-4 font-bold rounded-2xl text-sm transition-all flex items-center justify-center gap-2 shadow-xl ${
                allChecksPassed
                  ? 'bg-brand-600 hover:bg-brand-500 text-white shadow-brand-500/25 cursor-pointer'
                  : 'bg-slate-800 text-slate-500 border border-slate-800 cursor-not-allowed'
              }`}
            >
              <Maximize2 className="w-4 h-4" />
              <span>
                {allChecksPassed
                  ? 'Enter Full-Screen & Start Interview'
                  : 'Complete All Verifications to Enable Interview'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: ACTIVE FULL-SCREEN EXAMINATION ROOM
  // =========================================================================
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between select-none">
      {/* 1. PROFESSIONAL SECURE EXAMINATION HEADER */}
      <header className="h-16 px-6 sm:px-10 bg-slate-900/90 border-b border-slate-800/80 backdrop-blur flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-md">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-white tracking-wide">
              Smart<span className="text-brand-400">Recruit</span> Secure Examination Mode
            </h1>
            <p className="text-[10px] text-slate-400 font-medium">Session ID: {sessionId.slice(0, 8)}...</p>
          </div>
        </div>

        {/* Live Status Indicators */}
        <div className="flex items-center gap-3">
          {/* Active Screen Share & REC Badges */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-800/80 border border-slate-700/60 text-[11px] font-semibold text-slate-300">
            <div className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
            <span className="text-rose-400 font-bold uppercase tracking-wider text-[10px]">REC</span>
            <span className="text-slate-600">|</span>
            <Monitor className="w-3.5 h-3.5 text-indigo-400" />
            <span>Screen Live</span>
          </div>

          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700/60 text-xs font-semibold text-slate-300">
            <Bot className="w-3.5 h-3.5 text-brand-400" />
            <span>Question {(currentQuestion?.question_index ?? 0) + 1} of 5</span>
          </div>

          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700/60 text-xs font-bold text-slate-200">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>{formatTime(timeLeft)}</span>
          </div>

          {/* Security Strikes Badge */}
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
            violationCount === 0
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
              : violationCount === 1
              ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
              : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
          }`}>
            <Shield className="w-3.5 h-3.5" />
            <span>{3 - violationCount} / 3 Strikes Remaining</span>
          </div>
        </div>
      </header>

      {/* REAL-TIME AI PROCTORING ANOMALY ALERT BANNER */}
      {proctoringAlert && proctoringAlert.visible && (
        <div className={`px-6 py-3 border-b flex items-center justify-between text-xs transition-all animate-in slide-in-from-top-2 duration-300 ${
          proctoringAlert.severity === 'critical'
            ? 'bg-rose-950/90 border-rose-800 text-rose-200'
            : proctoringAlert.severity === 'high'
            ? 'bg-amber-950/90 border-amber-800 text-amber-200'
            : 'bg-indigo-950/90 border-indigo-800 text-indigo-200'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`p-1.5 rounded-lg shrink-0 ${
              proctoringAlert.severity === 'critical' ? 'bg-rose-500/20 text-rose-400' : 'bg-amber-500/20 text-amber-400'
            }`}>
              <AlertTriangle className="w-4 h-4 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white uppercase text-[11px] tracking-wide">
                  {proctoringAlert.title}
                </span>
                <span className="text-[10px] px-2 py-0.2 rounded-full bg-black/40 border border-white/10 font-mono">
                  Occurrence #{proctoringAlert.count}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {proctoringAlert.message}
              </p>
            </div>
          </div>
          <div className="text-[10px] text-slate-400 font-medium hidden sm:block shrink-0">
            Compliance Monitoring Active
          </div>
        </div>
      )}

      {/* 2. MAIN INTERVIEW EXAMINATION WORKSPACE */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-6 sm:p-8 flex flex-col justify-center space-y-6">
        {/* Terminal Notice if Terminated */}
        {isTerminated ? (
          <div className="p-8 rounded-3xl bg-rose-950/40 border border-rose-800/60 text-center space-y-4">
            <div className="inline-flex p-3 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
              <XCircle className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-extrabold text-white">Interview Terminated & Flagged for HR Review</h2>
            <p className="text-sm text-rose-200 max-w-lg mx-auto leading-relaxed">
              {terminationReason}
            </p>
            <div className="pt-4 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/candidate/applications')}
                className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs border border-slate-700"
              >
                Return to My Applications
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* AI Question Card */}
            <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-brand-950 via-slate-900 to-indigo-950 border border-slate-800 text-white shadow-2xl relative overflow-hidden">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold uppercase tracking-wider text-brand-400 bg-brand-500/10 px-3 py-1 rounded-full border border-brand-500/20">
                  {currentQuestion?.category || 'Technical'} Competency Dimension
                </span>
                <button
                  type="button"
                  onClick={() => speakText(currentQuestion?.question_text || '')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors border ${
                    isSpeaking
                      ? 'bg-brand-500 text-white border-brand-400'
                      : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-300'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{isSpeaking ? 'Speaking...' : 'Repeat Audio'}</span>
                </button>
              </div>
              <h2 className="text-lg sm:text-2xl font-bold leading-relaxed text-slate-100">
                "{currentQuestion?.question_text || 'Loading question...'}"
              </h2>
            </div>

            {/* Previous Turn Feedback */}
            {lastFeedback && (
              <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-800/60 text-emerald-200 text-xs flex items-start gap-3">
                <div className="w-2 h-2 rounded-full bg-emerald-400 mt-1 shrink-0"></div>
                <div>
                  <span className="font-bold text-white block">Previous Answer Evaluated ({lastFeedback.score}%)</span>
                  <span>{lastFeedback.feedback}</span>
                </div>
              </div>
            )}

            {/* Candidate Answer Workspace */}
            <div className="bg-slate-900/90 rounded-3xl border border-slate-800 p-6 sm:p-8 shadow-xl space-y-4">
              {sttError && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs rounded-xl flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>{sttError}</span>
                </div>
              )}

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Your Technical Response</label>
                  <span className="text-[10px] font-semibold text-brand-400 bg-brand-500/10 px-2 py-0.5 rounded-full border border-brand-500/20">
                    Faster-Whisper STT
                  </span>
                </div>

                <button
                  type="button"
                  onClick={toggleListening}
                  disabled={isTranscribing || isTerminated}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                    isListening
                      ? 'bg-rose-600 text-white animate-pulse shadow-lg shadow-rose-600/30'
                      : isTranscribing
                      ? 'bg-brand-500/10 text-brand-400 border border-brand-500/20 cursor-wait'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                  }`}
                >
                  {isListening ? (
                    <>
                      <MicOff className="w-3.5 h-3.5" />
                      <span>Stop & Transcribe</span>
                    </>
                  ) : isTranscribing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-400" />
                      <span>Transcribing...</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5 text-brand-400" />
                      <span>Speak Answer</span>
                    </>
                  )}
                </button>
              </div>

              <textarea
                rows={6}
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                placeholder="Type your structured answer here, or click 'Speak Answer' to speak naturally..."
                disabled={isTerminated}
                className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-4 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500 transition-colors"
              />

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500">
                  {answerText.split(/\s+/).filter(Boolean).length} words recorded
                </span>
                <button
                  type="button"
                  onClick={handleSubmitAnswer}
                  disabled={submitting || !answerText.trim() || isTerminated}
                  className="px-6 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-brand-500/25 transition-all flex items-center gap-2 disabled:opacity-40"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Scoring Answer...</span>
                    </>
                  ) : (
                    <>
                      <span>Submit & Next Question</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </>
        )}
      </main>

      {/* 3. EXAMINATION PROCTORING FOOTER */}
      <footer className="h-14 px-6 sm:px-10 bg-slate-900/90 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
          <span className="font-medium">Continuous Security & Screen Monitoring Active</span>
        </div>

        <div className="flex items-center gap-4">
          <span>Violations Logged: <b className="text-white">{violationCount} / 3</b></span>
          <span className="hidden sm:inline text-slate-600">•</span>
          <span className="hidden sm:inline">Human HR Review Enforced</span>
        </div>
      </footer>

      {/* =====================================================================
          FLOATING PICTURE-IN-PICTURE (PiP) WEBCAM PREVIEW
      ====================================================================== */}
      <div className="fixed bottom-20 right-6 z-40 w-44 sm:w-52 aspect-video bg-black rounded-2xl overflow-hidden border-2 border-brand-500/80 shadow-2xl">
        <video
          ref={activeWebcamVideoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover -scale-x-100"
        />
        <div className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur text-[9px] text-emerald-400 font-bold flex items-center gap-1 border border-emerald-500/30">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>PROCTORING CAM</span>
        </div>
      </div>

      {/* =====================================================================
          SCREEN SHARE DISCONNECTION RECOVERY MODAL
      ====================================================================== */}
      {screenDisconnected && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-amber-500/60 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 text-center">
            <div className="inline-flex p-3 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <MonitorOff className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-white">Screen Sharing Interrupted</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                You stopped sharing your display. Proctoring protocols require continuous entire screen sharing. Please reconnect immediately to avoid further security strikes.
              </p>
            </div>

            <button
              type="button"
              onClick={handleReconnectScreenShare}
              disabled={reconnectingScreen}
              className="w-full py-3 bg-brand-600 hover:bg-brand-500 text-white font-bold rounded-xl text-xs shadow-lg shadow-brand-500/25 transition-all flex items-center justify-center gap-2"
            >
              {reconnectingScreen ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Requesting Display...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Reconnect Entire Screen</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          CAMERA DISCONNECTION RECOVERY MODAL
      ====================================================================== */}
      {cameraDisconnected && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-rose-500/60 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 text-center">
            <div className="inline-flex p-3 rounded-2xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
              <CameraOff className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-white">Webcam Disconnected – Assessment Paused</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Your webcam video feed was disconnected. AI proctoring requires continuous facial and environment monitoring. Please reconnect your camera immediately to resume your interview.
              </p>
            </div>

            <button
              type="button"
              onClick={handleReconnectCamera}
              disabled={reconnectingCamera}
              className="w-full py-3 bg-brand-600 hover:bg-brand-500 text-white font-bold rounded-xl text-xs shadow-lg shadow-brand-500/25 transition-all flex items-center justify-center gap-2"
            >
              {reconnectingCamera ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Re-enabling Webcam...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Reconnect Camera</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          CONTINUOUS PROCTORING TEMPORARY PAUSE MODAL (RECOVERY MODAL)
      ====================================================================== */}
      {isProctoringPaused && !cameraDisconnected && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-slate-900 border border-amber-500/60 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 text-center">
            <div className="inline-flex p-3 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Camera className="w-8 h-8 animate-pulse" />
            </div>

            <div className="space-y-2">
              <span className="text-[10px] uppercase font-bold text-amber-400 tracking-wider bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
                Examination Temporarily Paused
              </span>
              <h2 className="text-xl font-extrabold text-white">Camera Visibility Required</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {proctoringPauseReason || 'Your face is not clearly detected or the camera appears obstructed. Please remove any covering and ensure you are sitting upright facing the camera.'}
              </p>
            </div>

            {/* In-Modal Live Camera Feed Mirror */}
            <div className="relative aspect-video rounded-2xl bg-black overflow-hidden border border-slate-700 mx-auto max-w-sm">
              <video
                ref={el => {
                  if (el && webcamStreamRef.current && el.srcObject !== webcamStreamRef.current) {
                    el.srcObject = webcamStreamRef.current;
                    el.muted = true;
                    el.playsInline = true;
                    el.play().catch(() => {});
                  }
                }}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover -scale-x-100"
              />
              <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur text-[10px] text-amber-300 font-mono flex items-center gap-1.5 border border-amber-500/30">
                <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                <span>Adjusting Position / Lighting</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-[11px] text-slate-400 text-left space-y-1">
              <p className="flex items-center gap-1.5 text-slate-300 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-brand-400 shrink-0" />
                <span>Your responses and timer are safely held.</span>
              </p>
              <p className="text-[10px] text-slate-500">
                The interview will automatically resume as soon as the camera view is clear and single face presence is confirmed.
              </p>
            </div>

            <button
              type="button"
              onClick={handleManualCheckCamera}
              disabled={checkingProctoringCamera}
              className="w-full py-3 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-lg shadow-brand-500/25 transition-all flex items-center justify-center gap-2"
            >
              {checkingProctoringCamera ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying Feed...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Verify Camera Feed Now</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          PROFESSIONAL SECURITY WARNING MODAL (STRIKES 1, 2, 3)
      ====================================================================== */}
      {activeWarning && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 text-center animate-in fade-in duration-200">
            <div className={`inline-flex p-3 rounded-2xl ${
              activeWarning.level === 1
                ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
            }`}>
              {activeWarning.level === 3 ? (
                <XCircle className="w-8 h-8" />
              ) : (
                <ShieldAlert className="w-8 h-8" />
              )}
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-extrabold text-white tracking-tight">{activeWarning.title}</h2>
              <p className="text-xs text-slate-300 leading-relaxed">{activeWarning.message}</p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-around text-xs">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Strikes Logged</span>
                <span className={`text-base font-extrabold ${activeWarning.level === 3 ? 'text-rose-400' : 'text-amber-400'}`}>
                  {violationCount} of 3
                </span>
              </div>
              <div className="h-6 w-px bg-slate-800"></div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Chances Remaining</span>
                <span className="text-base font-extrabold text-slate-200">
                  {Math.max(0, 3 - violationCount)}
                </span>
              </div>
            </div>

            {activeWarning.level < 3 ? (
              <button
                type="button"
                onClick={handleReturnToInterview}
                className="w-full py-3 bg-brand-600 hover:bg-brand-500 text-white font-bold rounded-xl text-xs shadow-lg shadow-brand-500/25 transition-all flex items-center justify-center gap-2"
              >
                <Maximize2 className="w-4 h-4" />
                <span>Return to Full-Screen Interview</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/candidate/applications')}
                className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs border border-slate-700 transition-all"
              >
                Go to My Applications
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
