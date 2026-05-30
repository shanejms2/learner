"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { apiFetch } from "@/lib/api";
import { redirectIfUnauthorized } from "@/lib/auth";
import { apiErrorMessage } from "@/lib/http-error";

export type UseVoiceAnswerOptions = {
  onTranscript: (text: string) => void;
  onError?: (message: string) => void;
};

function pickRecorderMimeType(): string {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return "";
}

export function useVoiceAnswer({ onTranscript, onError }: UseVoiceAnswerOptions) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const callbacksRef = useRef({ onTranscript, onError });

  callbacksRef.current = { onTranscript, onError };

  useEffect(() => {
    setSupported(
      typeof window !== "undefined" &&
        Boolean(navigator.mediaDevices?.getUserMedia) &&
        typeof MediaRecorder !== "undefined"
    );
  }, []);

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const uploadRecording = useCallback(async (blob: Blob, mimeType: string) => {
    setTranscribing(true);
    try {
      const form = new FormData();
      const ext = mimeType.includes("mp4") ? "m4a" : "webm";
      form.append("file", blob, `answer.${ext}`);

      const res = await apiFetch("/api/transcribe", {
        method: "POST",
        body: form,
      });
      if (redirectIfUnauthorized(res)) {
        return;
      }
      if (!res.ok) {
        throw new Error(
          await apiErrorMessage(
            res,
            "Could not transcribe your recording. Please try again."
          )
        );
      }
      const data = (await res.json()) as { text?: string };
      const text = data.text?.trim() ?? "";
      if (!text) {
        callbacksRef.current.onError?.(
          "Could not make out any words — try speaking again."
        );
        return;
      }
      callbacksRef.current.onTranscript(text);
    } catch (err) {
      callbacksRef.current.onError?.(
        err instanceof Error ? err.message : "Could not transcribe your recording."
      );
    } finally {
      setTranscribing(false);
    }
  }, []);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      setListening(false);
      setTranscribing(false);
      releaseStream();
      return;
    }
    setListening(false);
    setTranscribing(true);
    recorder.stop();
  }, [releaseStream]);

  const start = useCallback(async () => {
    if (transcribing) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickRecorderMimeType();
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined
      );

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        releaseStream();
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || mimeType || "audio/webm",
        });
        chunksRef.current = [];
        recorderRef.current = null;

        if (blob.size < 64) {
          setTranscribing(false);
          callbacksRef.current.onError?.(
            "No audio captured. Try speaking closer to the mic."
          );
          return;
        }
        void uploadRecording(blob, blob.type);
      };

      recorder.onerror = () => {
        setListening(false);
        setTranscribing(false);
        releaseStream();
        recorderRef.current = null;
        chunksRef.current = [];
        callbacksRef.current.onError?.("Recording failed. Try again.");
      };

      recorderRef.current = recorder;
      recorder.start();
      setListening(true);
    } catch {
      releaseStream();
      callbacksRef.current.onError?.(
        "Microphone access was blocked. Allow the mic in your browser settings."
      );
    }
  }, [releaseStream, transcribing, uploadRecording]);

  const toggle = useCallback(() => {
    if (transcribing) return;
    if (listening) {
      stop();
    } else {
      void start();
    }
  }, [listening, start, stop, transcribing]);

  useEffect(() => {
    return () => {
      recorderRef.current?.stop();
      releaseStream();
    };
  }, [releaseStream]);

  return { supported, listening, transcribing, start, stop, toggle };
}
