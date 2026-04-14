const BASE_QUESTIONS = [
  { word: 'żaba', before: '', after: 'aba', correct: 'ż' },
  { word: 'żółw', before: '', after: 'ółw', correct: 'ż' },
  { word: 'żołnierz', before: '', after: 'ołnierz', correct: 'ż' },
  { word: 'żelazo', before: '', after: 'elazo', correct: 'ż' },
  { word: 'żmija', before: '', after: 'mija', correct: 'ż' },
  { word: 'żuraw', before: '', after: 'uraw', correct: 'ż' },
  { word: 'żniwa', before: '', after: 'niwa', correct: 'ż' },
  { word: 'mąż', before: 'mą', after: '', correct: 'ż' },
  { word: 'jeż', before: 'je', after: '', correct: 'ż' },
  { word: 'małżeństwo', before: 'mał', after: 'eństwo', correct: 'ż' },
  { word: 'podróż', before: 'podró', after: '', correct: 'ż' },
  { word: 'zwyżka', before: 'zwy', after: 'ka', correct: 'ż' },
  { word: 'żebro', before: '', after: 'ebro', correct: 'ż' },
  { word: 'żarówka', before: '', after: 'arówka', correct: 'ż' },
  { word: 'żebranina', before: '', after: 'ebranina', correct: 'ż' },
  { word: 'dżungla', before: 'd', after: 'ungla', correct: 'ż' },
  { word: 'użerać', before: 'u', after: 'erać', correct: 'ż' },
  { word: 'tuż', before: 'tu', after: '', correct: 'ż' },
  { word: 'dróżka', before: 'dró', after: 'ka', correct: 'ż' },
  { word: 'mrożonka', before: 'mro', after: 'onka', correct: 'ż' },
  { word: 'rozżarzyć', before: 'roz', after: 'arzyć', correct: 'ż' },
  { word: 'ożóg', before: 'o', after: 'óg', correct: 'ż' },
  { word: 'rozżalenie', before: 'roz', after: 'alenie', correct: 'ż' },
  { word: 'rzeka', before: '', after: 'eka', correct: 'rz' },
  { word: 'rzecz', before: '', after: 'ecz', correct: 'rz' },
  { word: 'brzeg', before: 'b', after: 'eg', correct: 'rz' },
  { word: 'drzewo', before: 'd', after: 'ewo', correct: 'rz' },
  { word: 'burza', before: 'bu', after: 'a', correct: 'rz' },
  { word: 'marzyć', before: 'ma', after: 'yć', correct: 'rz' },
  { word: 'przedszkole', before: 'p', after: 'edszkole', correct: 'rz' },
  { word: 'przyjaciel', before: 'p', after: 'yjaciel', correct: 'rz' },
  { word: 'grzmot', before: 'g', after: 'mot', correct: 'rz' },
  { word: 'orzech', before: 'o', after: 'ech', correct: 'rz' },
  { word: 'wierzba', before: 'wie', after: 'ba', correct: 'rz' },
  { word: 'krzew', before: 'k', after: 'ew', correct: 'rz' },
  { word: 'rzut', before: '', after: 'ut', correct: 'rz' },
  { word: 'rzepak', before: '', after: 'epak', correct: 'rz' },
  { word: 'rzodkiewka', before: '', after: 'odkiewka', correct: 'rz' },
  { word: 'trzeba', before: 't', after: 'eba', correct: 'rz' },
  { word: 'trzy', before: 't', after: 'y', correct: 'rz' },
  { word: 'drzwi', before: 'd', after: 'wi', correct: 'rz' },
  { word: 'brzoskwinia', before: 'b', after: 'oskwinia', correct: 'rz' },
  { word: 'wrzos', before: 'w', after: 'os', correct: 'rz' },
  { word: 'przerwa', before: 'p', after: 'erwa', correct: 'rz' },
  { word: 'trzepak', before: 't', after: 'epak', correct: 'rz' },
  { word: 'twarz', before: 'twa', after: '', correct: 'rz' },
  { word: 'kurz', before: 'ku', after: '', correct: 'rz' },
  { word: 'marzanna', before: 'ma', after: 'anna', correct: 'rz' },
  { word: 'murarz', before: 'mura', after: '', correct: 'rz' },
  { word: 'żagiel', before: '', after: 'agiel', correct: 'ż' },
  { word: 'żart', before: '', after: 'art', correct: 'ż' },
  { word: 'żar', before: '', after: 'ar', correct: 'ż' },
  { word: 'żur', before: '', after: 'ur', correct: 'ż' },
  { word: 'żubr', before: '', after: 'ubr', correct: 'ż' },
  { word: 'żmijka', before: '', after: 'mijka', correct: 'ż' },
  { word: 'żołądek', before: '', after: 'ołądek', correct: 'ż' },
  { word: 'żebrak', before: '', after: 'ebrak', correct: 'ż' },
  { word: 'każdy', before: 'ka', after: 'dy', correct: 'ż' },
  { word: 'drożdże', before: 'dro', after: 'dże', correct: 'ż' },
  { word: 'rząd', before: '', after: 'ąd', correct: 'rz' },
  { word: 'wrzesień', before: 'w', after: 'esień', correct: 'rz' },
  { word: 'rzemiosło', before: '', after: 'emiosło', correct: 'rz' },
  { word: 'rzęsa', before: '', after: 'ęsa', correct: 'rz' },
  { word: 'rzesza', before: '', after: 'esza', correct: 'rz' },
  { word: 'chrzan', before: 'ch', after: 'an', correct: 'rz' },
  { word: 'chrzest', before: 'ch', after: 'est', correct: 'rz' },
  { word: 'przepis', before: 'p', after: 'epis', correct: 'rz' },
  { word: 'trzeci', before: 't', after: 'eci', correct: 'rz' },
  { word: 'trzmiel', before: 't', after: 'miel', correct: 'rz' },
]

function shuffle(array) {
  // Fisher-Yates
  const a = array.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function pickRandomQuestions(baseQuestions, count) {
  // Losujemy bez powtórzeń.
  const pool = shuffle(baseQuestions)
  return pool.slice(0, count)
}

function $(id) {
  return document.getElementById(id)
}

function buildPreview(q, choice) {
  return `${q.before}${choice}${q.after}`
}

function getSelectedChoice() {
  const z = $('ot-choice-z')
  const rz = $('ot-choice-rz')
  if (z?.checked) return 'ż'
  if (rz?.checked) return 'rz'
  return null
}

function setSelectedChoice(choice) {
  const z = $('ot-choice-z')
  const rz = $('ot-choice-rz')
  if (!z || !rz) return
  z.checked = choice === 'ż'
  rz.checked = choice === 'rz'
}

function setHidden(sectionEl, hidden) {
  sectionEl.classList.toggle('ot-hidden', hidden)
}

function renderQuestion(q, questionNumber, totalQuestions) {
  const titleEl = $('ot-q-title')
  const qWordEl = $('ot-q-word')
  const qCounterEl = $('ot-q-counter')
  const previewZEl = $('ot-preview-z')
  const previewRzEl = $('ot-preview-rz')

  if (qCounterEl) qCounterEl.textContent = `Pytanie ${questionNumber}/${totalQuestions}`
  if (titleEl) titleEl.textContent = 'Uzupełnij słowo'

  // Wyświetlamy fragmenty przed i po, a w środku sygnalizujemy brakującą sekwencję.
  // Wartość w środku różni się długością (`ż` vs `rz`), więc pokazujemy je w formie podglądu.
  const missingSpan = `<span class="ot-gap">[ ? ]</span>`
  qWordEl.innerHTML = `${q.before}${missingSpan}${q.after}`

  if (previewZEl) previewZEl.textContent = `ż: ${buildPreview(q, 'ż')}`
  if (previewRzEl) previewRzEl.textContent = `rz: ${buildPreview(q, 'rz')}`
}

function renderResults({ questions, answers }) {
  const resultsSummaryEl = $('ot-results-summary')
  const resultsListEl = $('ot-results-list')

  const correctCount = answers.reduce((acc, a, idx) => {
    const q = questions[idx]
    return acc + (a === q.correct ? 1 : 0)
  }, 0)

  const percent = (correctCount / questions.length) * 100

  if (resultsSummaryEl) {
    const targetLine =
      percent > 90 ? 'Gratulacje! To prawie na 100%.' : 'Spróbuj jeszcze raz – da się poprawić.'
    resultsSummaryEl.textContent = `Wynik: ${correctCount}/${questions.length} (${Math.round(
      percent,
    )}%). ${targetLine}`
  }

  if (resultsListEl) {
    resultsListEl.innerHTML = ''
    questions.forEach((q, idx) => {
      const userChoice = answers[idx]
      const isOk = userChoice === q.correct
      const row = document.createElement('div')
      row.className = 'ot-result-row'

      const left = document.createElement('div')
      left.className = 'ot-result-left'

      const word = document.createElement('div')
      word.className = 'ot-result-word'
      word.textContent = q.word

      const meta = document.createElement('div')
      meta.className = 'ot-result-meta'
      meta.textContent = `Twoja odpowiedź: ${userChoice ?? '—'}; Poprawnie: ${q.correct}`

      left.appendChild(word)
      left.appendChild(meta)

      const pill = document.createElement('div')
      pill.className = `ot-pill ${isOk ? 'ot-pill--ok' : 'ot-pill--bad'}`
      pill.textContent = isOk ? 'OK' : 'BŁĄD'

      row.appendChild(left)
      row.appendChild(pill)
      resultsListEl.appendChild(row)
    })
  }

  if (percent > 90) {
    // Nagroda jest modalem z losowym filmem.
    void showModal()
  }
}

let rewardVideosPromise = null

function parseVideoIdFromLine(line) {
  const trimmed = String(line || '').trim()
  if (!trimmed || trimmed.startsWith('#')) return null

  // Raw videoId
  if (/^[a-zA-Z0-9_-]{6,}$/.test(trimmed) && !trimmed.includes('://')) return trimmed

  // watch?v=VIDEO_ID
  const watchMatch = trimmed.match(/(?:\?|&)v=([a-zA-Z0-9_-]{6,})/)
  if (watchMatch?.[1]) return watchMatch[1]

  // embed/VIDEO_ID
  const embedMatch = trimmed.match(/\/embed\/([a-zA-Z0-9_-]{6,})/)
  if (embedMatch?.[1]) return embedMatch[1]

  return null
}

function buildEmbedSrc(videoId) {
  return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`
}

async function loadRewardVideos() {
  if (rewardVideosPromise) return rewardVideosPromise

  rewardVideosPromise = (async () => {
    try {
      // Dodajemy znacznik czasu, żeby praktycznie wykluczyć cache (dev/proxy potrafi trzymać odpowiedź).
      const resp = await fetch(
        `/ortografia/ortografia-reward-videos.txt?ts=${Date.now()}`,
        { cache: 'no-store' },
      )
      if (!resp.ok) return []
      const text = await resp.text()
      const ids = text
        .split('\n')
        .map((line) => parseVideoIdFromLine(line))
        .filter(Boolean)
      return ids
    } catch {
      return []
    }
  })()

  return rewardVideosPromise
}

async function showModal() {
  const backdrop = $('ot-modal-backdrop')
  if (!backdrop) return

  // Jeśli użytkownik zmienił listę w pliku, to chcemy natychmiast to uwzględnić.
  rewardVideosPromise = null

  const iframe = $('ot-video')
  if (iframe) iframe.src = 'about:blank'

  backdrop.classList.remove('ot-hidden')
  backdrop.setAttribute('aria-hidden', 'false')

  const ids = await loadRewardVideos()
  if (!iframe || !ids.length) return

  const videoId = ids[Math.floor(Math.random() * ids.length)]
  iframe.src = buildEmbedSrc(videoId)
}

function hideModal() {
  const backdrop = $('ot-modal-backdrop')
  if (!backdrop) return

  const iframe = $('ot-video')
  if (iframe) iframe.src = 'about:blank'

  backdrop.classList.add('ot-hidden')
  backdrop.setAttribute('aria-hidden', 'true')
}

function init() {
  const startSection = $('ot-start')
  const questionSection = $('ot-question')
  const resultsSection = $('ot-results')

  const startBtn = $('ot-start-btn')
  const nextBtn = $('ot-next-btn')
  const backBtn = $('ot-back-btn')
  const rewardImmediateBtn = $('ot-test-reward-immediate-btn')
  const restartBtn = $('ot-restart-btn')
  const modalCloseBtn = $('ot-modal-close')
  const modalBackdrop = $('ot-modal-backdrop')

  // Stan gry zmieniany przy każdym "Start" (losowanie 20 słów).
  let questions = []
  let answers = []
  let currentIdx = 0

  function syncNavButtons() {
    if (backBtn) backBtn.disabled = currentIdx <= 0
  }

  function setScreen(screen) {
    setHidden(startSection, screen !== 'start')
    setHidden(questionSection, screen !== 'question')
    setHidden(resultsSection, screen !== 'results')
  }

  function loadCurrentAnswer() {
    const choice = answers[currentIdx]
    setSelectedChoice(choice)
  }

  function persistCurrentChoice() {
    const choice = getSelectedChoice()
    if (choice) answers[currentIdx] = choice
    return choice
  }

  function goNext() {
    if (!questions.length) return

    const choice = persistCurrentChoice()
    if (!choice) {
      alert('Wybierz najpierw `ż` lub `rz`.')
      return
    }

    currentIdx += 1
    if (currentIdx >= questions.length) {
      // finalize
      setScreen('results')
      renderResults({ questions, answers })
      return
    }

    renderQuestion(questions[currentIdx], currentIdx + 1, questions.length)
    loadCurrentAnswer()
    syncNavButtons()
  }

  function goBack() {
    if (!questions.length) return
    if (currentIdx <= 0) return

    // Zapisz wybór z bieżącego pytania (jeśli jest), żeby cofnięcie nie usuwało zaznaczenia.
    persistCurrentChoice()

    currentIdx -= 1
    renderQuestion(questions[currentIdx], currentIdx + 1, questions.length)
    loadCurrentAnswer()
    syncNavButtons()
  }

  function startQuiz() {
    // Losujemy 20 słów (bez powtórzeń).
    questions = pickRandomQuestions(BASE_QUESTIONS, 20)
    answers = new Array(questions.length).fill(null)
    currentIdx = 0
    hideModal()
    setScreen('question')
    renderQuestion(questions[currentIdx], currentIdx + 1, questions.length)
    loadCurrentAnswer()
    syncNavButtons()
  }

  startBtn?.addEventListener('click', startQuiz)
  nextBtn?.addEventListener('click', goNext)
  backBtn?.addEventListener('click', goBack)
  restartBtn?.addEventListener('click', startQuiz)
  rewardImmediateBtn?.addEventListener('click', () => {
    void showModal()
  })

  modalCloseBtn?.addEventListener('click', () => hideModal())
  modalBackdrop?.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) hideModal()
  })

  // Initial screen
  setScreen('start')
}

document.addEventListener('DOMContentLoaded', init)

