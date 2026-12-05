import { localModelInstalled, localModelSpeech } from './vosk-local.js';
import { parseOnboardingVoiceCommand, readBackOnboardingAmount } from '../../../packages/voice-commands/src/index.js';

const el = (tag, text, className) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (className) n.className = className;
  return n;
};

export function mountVoiceOnboardingUI({ container, tx = fr => fr, getContextWords = () => [], onCommand = () => {} }) {
  container.replaceChildren();
  const root = el('div', undefined, 'voice-onboarding-box stack compact');

  const steps = [
    tx('1. Dites le nom de votre groupe (ex. : « Le groupe s’appelle Étoile »).', '1. Say your group name (e.g. "The group name is Etoile").'),
    tx('2. Dites la fréquence (ex. : « mensuel » ou « chaque semaine »).', '2. Say the schedule (e.g. "monthly" or "weekly").'),
    tx('3. Ajoutez les membres (ex. : « ajouter membre Maman Marie »).', '3. Add members (e.g. "add member Maman Marie").'),
    tx('4. Dites la rubrique et le montant (ex. : « tontine 5000 ») ou les cotisations.', '4. Say rubric and amount or member contributions.'),
    tx('5. Dites le bénéficiaire du tour (ex. : « bénéficiaire Maman Marie »).', '5. Say the beneficiary.')
  ];
  let stepIndex = 0;
  let voskSession = null;
  let webSpeech = null;
  let webSpeechActive = false;

  const speak = text => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR';
        u.rate = 0.95;
        window.speechSynthesis.speak(u);
      }
    } catch {}
  };

  const guideText = el('p', steps[stepIndex], 'voice-onboarding-guide');
  const status = el('p', tx('Prêt. Vous pouvez parler hors ligne (Vosk) ou dicter/saisir une phrase simple.', 'Ready. Speak offline (Vosk) or type a simple spoken phrase.'), 'hint');
  status.setAttribute('role', 'status');

  const controls = el('div', undefined, 'actions');
  const talkBtn = el('button', tx('🎙️ Parler maintenant', '🎙️ Speak now'), 'primary eco-touch-btn');
  talkBtn.type = 'button';

  const readBtn = el('button', tx('🔊 Relire l’étape à voix haute', '🔊 Read step aloud'), 'secondary eco-touch-btn');
  readBtn.type = 'button';

  const nextStepBtn = el('button', tx('Étape suivante →', 'Next step →'), 'secondary eco-touch-btn');
  nextStepBtn.type = 'button';

  const fallbackRow = el('div', undefined, 'actions');
  const transcriptInput = document.createElement('input');
  transcriptInput.type = 'text';
  transcriptInput.placeholder = tx('Ou tapez ce que vous venez de dire (ex. : Cotisation Maman Marie 5000)', 'Or type spoken phrase');
  transcriptInput.setAttribute('aria-label', tx('Phrase vocale de création', 'Spoken onboarding phrase'));
  const applyPhraseBtn = el('button', tx('Comprendre cette phrase', 'Interpret phrase'), 'secondary eco-touch-btn');
  applyPhraseBtn.type = 'button';

  const feedbackBox = el('div', undefined, 'voice-onboarding-feedback stack compact');

  const handleTranscript = text => {
    const clean = String(text || '').trim();
    if (!clean) return;
    const cmd = parseOnboardingVoiceCommand(clean);
    feedbackBox.replaceChildren();

    if (cmd.action === 'NEXT_STEP') {
      stepIndex = Math.min(steps.length - 1, stepIndex + 1);
      guideText.textContent = steps[stepIndex];
      speak(guideText.textContent);
      return;
    }
    if (cmd.action === 'PREV_STEP') {
      stepIndex = Math.max(0, stepIndex - 1);
      guideText.textContent = steps[stepIndex];
      speak(guideText.textContent);
      return;
    }
    if (cmd.action === 'REPEAT') {
      speak(guideText.textContent);
      return;
    }

    const card = el('article', undefined, cmd.readBack?.smallNumberWarning ? 'item truth-notice' : 'item');
    card.append(el('strong', `« ${clean} »`));
    if (cmd.readBack) {
      card.append(el('p', cmd.readBack.spokenText));
      speak(cmd.readBack.spokenText);
      if (cmd.readBack.smallNumberWarning) {
        const clarify = el('div', undefined, 'actions');
        const keepExact = el('button', tx(`Garder ${cmd.readBack.confirmedAmount} F CFA`, `Keep ${cmd.readBack.confirmedAmount} XAF`), 'secondary');
        keepExact.type = 'button';
        keepExact.onclick = () => {
          onCommand({ ...cmd, amount: cmd.readBack.confirmedAmount, explicitlyConfirmed: true });
          status.textContent = tx(`${cmd.readBack.confirmedAmount} F CFA confirmé.`, `${cmd.readBack.confirmedAmount} XAF confirmed.`);
          card.remove();
        };
        const useThousand = el('button', tx(`Corriger vers ${cmd.readBack.confirmedAmount * 1000} F CFA`, `Use ${cmd.readBack.confirmedAmount * 1000} XAF`), 'primary');
        useThousand.type = 'button';
        useThousand.onclick = () => {
          onCommand({ ...cmd, amount: cmd.readBack.confirmedAmount * 1000, explicitlyConfirmed: true });
          status.textContent = tx(`${cmd.readBack.confirmedAmount * 1000} F CFA confirmé.`, `${cmd.readBack.confirmedAmount * 1000} XAF confirmed.`);
          card.remove();
        };
        clarify.append(keepExact, useThousand);
        card.append(clarify);
        feedbackBox.append(card);
        // Never auto-apply a small 1..50 number without explicit choice
        return;
      }
    }
    feedbackBox.append(card);
    onCommand(cmd);
    status.textContent = tx('Compris et ajouté au brouillon : vérifiez dans l’aperçu ci-dessous.', 'Understood and added to draft: review below.');
  };

  readBtn.onclick = () => speak(guideText.textContent);
  nextStepBtn.onclick = () => {
    stepIndex = (stepIndex + 1) % steps.length;
    guideText.textContent = steps[stepIndex];
    speak(guideText.textContent);
  };
  applyPhraseBtn.onclick = () => {
    handleTranscript(transcriptInput.value);
    transcriptInput.value = '';
  };

  talkBtn.onclick = async () => {
    const installed = await localModelInstalled().catch(() => false);
    if (installed) {
      if (!voskSession) {
        const grammar = [...new Set([...(getContextWords() || []), 'suivant', 'precedent', 'repeter', 'annuler', 'tontine', 'membre', 'beneficiaire', 'mensuel', 'hebdomadaire', 'francs'])].slice(0, 120);
        voskSession = localModelSpeech(
          text => {
            talkBtn.textContent = tx('🎙️ Parler maintenant', '🎙️ Speak now');
            handleTranscript(text);
          },
          (active, msg) => {
            status.textContent = msg;
            talkBtn.textContent = active ? tx('⏹ Arrêter l’écoute', '⏹ Stop listening') : tx('🎙️ Parler maintenant', '🎙️ Speak now');
          },
          { grammar }
        );
      }
      voskSession.toggle();
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      status.textContent = tx('Micro / modèle vocal indisponible ici : tapez votre phrase dans le champ à côté.', 'Microphone / local model unavailable here: type your phrase in the adjacent field.');
      transcriptInput.focus();
      return;
    }
    if (webSpeechActive) {
      webSpeechActive = false;
      try { webSpeech?.stop?.(); } catch {}
      talkBtn.textContent = tx('🎙️ Parler maintenant', '🎙️ Speak now');
      return;
    }
    webSpeech = new SpeechRecognition();
    webSpeech.lang = document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR';
    webSpeech.interimResults = false;
    webSpeechActive = true;
    talkBtn.textContent = tx('⏹ Arrêter l’écoute', '⏹ Stop listening');
    webSpeech.onresult = event => {
      const text = event.results?.[0]?.[0]?.transcript || '';
      if (text) handleTranscript(text);
    };
    webSpeech.onend = () => {
      webSpeechActive = false;
      talkBtn.textContent = tx('🎙️ Parler maintenant', '🎙️ Speak now');
    };
    try { webSpeech.start(); } catch { webSpeechActive = false; }
  };

  controls.append(talkBtn, readBtn, nextStepBtn);
  fallbackRow.append(transcriptInput, applyPhraseBtn);
  root.append(guideText, controls, fallbackRow, status, feedbackBox);
  container.append(root);

  return {
    interpretText: handleTranscript,
    setStep: i => {
      stepIndex = Math.max(0, Math.min(steps.length - 1, i));
      guideText.textContent = steps[stepIndex];
    }
  };
}
