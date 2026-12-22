import type { Language } from '../types/giveaway';

export interface Translations {
  brand: {
    name: string;
    prizeShort: string;
    prizeFull: string;
    liveTag: string;
    simulationTag: string;
    demoTag: string;
  };
  header: {
    entrantsLabel: string;
    entrantsShort: string;
    soundOn: string;
    soundOff: string;
    soundEnableHint: string;
    fairnessLabel: string;
    fairnessShort: string;
    switchLangAria: string;
  };
  countdown: {
    liveDrawAt: string;
    tonightMmt: string;
    entriesLockIn: string;
    entriesLockedBanner: string;
    ignitionLabel: string;
    hyperdriveLabel: string;
    finalSecondsLabel: string;
    rouletteLabel: string;
    drawCompleteLabel: string;
    hours: string;
    minutes: string;
    seconds: string;
    previewModeBadge: string;
    exitPreview: string;
  };
  dock: {
    inputPlaceholder: string;
    passcodePlaceholder: string;
    passcodeLabel: string;
    joinButton: string;
    joiningButton: string;
    helperDefault: string;
    enteringAs: string;
    lockedInOrbit: string;
    entryNumber: string;
    locatePlanet: string;
    locatingPlanet: string;
    entriesLockedTitle: string;
    entriesLockedSubtitle: string;
    yourSpotLocked: string;
    drawInProgressTitle: string;
    drawCompleteTitle: string;
    viewWinnerCard: string;
    orbitHint: string;
    noEntriesYet: string;
    nonPremiumCheckbox: string;
    nonPremiumRequiredError: string;
    removedEntryTitle: string;
    removedEntryBody: string;
    premiumRejectedBannerEn: string;
    premiumRejectedBannerMy: string;
    premiumAlreadyRejectedInline: string;
    dismissNotice: string;
  };
  tooltip: {
    entryBadge: string;
    yourPlanet: string;
    joinedAt: string;
    openTelegram: string;
    close: string;
  };
  winner: {
    rouletteEyebrow: string;
    rouletteSub: string;
    lockingTarget: string;
    battleAlignEyebrow: string;
    battleAlignSub: string;
    battleClashEyebrow: string;
    battleFinalBadge: string;
    battleRoundPrefix: string;
    battleChallengersLabel: string;
    battleSurvivorsLeft: string;
    battleEliminated: string;
    battleAdvances: string;
    battleLastStandingFlash: string;
    battleLastStandingBadge: string;
    battleSurvivedTemplate: string;
    battleSurvivedSingle: string;
    battleSoleChallenger: string;
    officialWinner: string;
    prizeSubtitle: string;
    youWonBadge: string;
    openTelegram: string;
    copyProof: string;
    proofCopied: string;
    replayCeremony: string;
    view3dScene: string;
    totalEntrants: string;
    drawTime: string;
    drawHash: string;
    noEntrantsTitle: string;
    noEntrantsBody: string;
    simulationNotice: string;
    returnToLive: string;
    disqualifiedSkippedNote: string;
  };
  fairness: {
    title: string;
    subtitle: string;
    antiCheatHeading: string;
    ruleUniqueTitle: string;
    ruleUniqueDesc: string;
    ruleDeviceTitle: string;
    ruleDeviceDesc: string;
    ruleNonPremiumTitle: string;
    ruleNonPremiumDesc: string;
    ruleClockTitle: string;
    ruleClockDesc: string;
    formulaHeading: string;
    formulaDesc: string;
    liveProofHeading: string;
    pendingDraw: string;
    copyHash: string;
    copied: string;
    totalCounted: string;
    winnerIndex: string;
    disqualifiedCount: string;
    close: string;
  };
  admin: {
    title: string;
    subtitle: string;
    pinPromptTitle: string;
    pinPromptDesc: string;
    pinPlaceholder: string;
    unlockButton: string;
    invalidPin: string;
    lockButton: string;
    simHeading: string;
    simDesc: string;
    simRunLive: string;
    simRunMock: string;
    simReset: string;
    simActiveNotice: string;
    eligibilityHeading: string;
    disqualifyWinnerBtn: string;
    disqualifySuccess: string;
    disqualifiedListLabel: string;
    restoreHandle: string;
    passcodeHeading: string;
    passcodeEnableLabel: string;
    passcodeNewPlaceholder: string;
    passcodeSave: string;
    passcodeSaved: string;
    targetHeading: string;
    targetTonight: string;
    targetPlus2m: string;
    targetCustomSave: string;
    targetSaved: string;
    entriesHeading: string;
    searchPlaceholder: string;
    exportCsv: string;
    clearAll: string;
    clearConfirm: string;
    clearCancel: string;
    deleteEntry: string;
    rejectPremiumBtn: string;
    rejectPremiumShort: string;
    rejectedPremiumListLabel: string;
    openWinnerTg: string;
    noMatches: string;
    demoModeWarning: string;
    close: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    brand: {
      name: 'INFERNO X',
      prizeShort: '12M PREMIUM',
      prizeFull: '12-MONTH TELEGRAM PREMIUM',
      liveTag: 'LIVE',
      simulationTag: 'PREVIEW',
      demoTag: 'LOCAL DEMO',
    },
    header: {
      entrantsLabel: 'Entrants',
      entrantsShort: 'IN',
      soundOn: 'Sound On',
      soundOff: 'Sound Muted',
      soundEnableHint: 'Tap for live audio FX',
      fairnessLabel: 'Provably Fair',
      fairnessShort: 'Fair',
      switchLangAria: 'Switch language to Burmese',
    },
    countdown: {
      liveDrawAt: 'LIVE DRAW • 12:00 AM MMT',
      tonightMmt: 'DEC 23 • 00:00 MMT',
      entriesLockIn: 'Entries lock 15s before draw',
      entriesLockedBanner: 'ENTRIES LOCKED — DRAW IMMINENT',
      ignitionLabel: 'IGNITION • FINAL 10 MIN',
      hyperdriveLabel: 'HYPERDRIVE • FINAL 60 SECONDS',
      finalSecondsLabel: 'LAUNCH IMMINENT',
      rouletteLabel: '1v1 BALL CLASH IN PROGRESS',
      drawCompleteLabel: 'DRAW COMPLETE — WINNER CROWNED',
      hours: 'HRS',
      minutes: 'MIN',
      seconds: 'SEC',
      previewModeBadge: 'SIMULATION PREVIEW',
      exitPreview: 'Exit Preview',
    },
    dock: {
      inputPlaceholder: '@username / t.me/...',
      passcodePlaceholder: 'Group passcode',
      passcodeLabel: 'Group Passcode Required',
      joinButton: 'Enter Draw',
      joiningButton: 'Launching...',
      helperDefault: '1 spot per device • Non-Premium Telegram accounts only',
      enteringAs: 'Entering as',
      lockedInOrbit: 'LOCKED IN ORBIT',
      entryNumber: 'ENTRY',
      locatePlanet: 'Locate My Planet',
      locatingPlanet: 'Locking On...',
      entriesLockedTitle: 'Entries Locked — Watch the Draw Live',
      entriesLockedSubtitle:
        'Cutoff reached at T-15s. Winner selection runs automatically at 00:00:00 MMT.',
      yourSpotLocked: 'Your spot is locked:',
      drawInProgressTitle: 'Selecting Official Winner...',
      drawCompleteTitle: 'Official Winner Crowned',
      viewWinnerCard: 'View Winner Proof',
      orbitHint: 'Drag to orbit • Tap any planet',
      noEntriesYet: 'Be the first challenger to enter orbit',
      nonPremiumCheckbox:
        'I confirm this account does not have Telegram Premium — existing Premium accounts are checked & removed before 12:00 AM',
      nonPremiumRequiredError:
        'Please confirm your account does not have Telegram Premium to enter.',
      removedEntryTitle: 'Your entry was removed',
      removedEntryBody: 'Account ineligible or already has Telegram Premium.',
      premiumRejectedBannerEn:
        'already has Telegram Premium. Your device has been unlocked — please enter a non-Premium Telegram account.',
      premiumRejectedBannerMy:
        'တွင် Telegram Premium ရှိပြီးသားဖြစ်၍ ဖယ်ရှားလိုက်ပါပြီ — Premium မရှိသေးသော အခြား Telegram အကောင့်တစ်ခု ထပ်မံထည့်သွင်းနိုင်ပါသည်။',
      premiumAlreadyRejectedInline:
        'was already rejected because it has Telegram Premium. Please enter a non-Premium account.',
      dismissNotice: 'Dismiss',
    },
    tooltip: {
      entryBadge: 'ENTRY',
      yourPlanet: 'YOUR PLANET',
      joinedAt: 'Entered',
      openTelegram: 'Open in Telegram',
      close: 'Close',
    },
    winner: {
      rouletteEyebrow: 'PROVABLY FAIR LIVE DRAW',
      rouletteSub: 'Synchronizing SHA-256 orbital lock...',
      lockingTarget: 'LOCKING ON WINNER',
      battleAlignEyebrow: 'BATTLE LINEUP FORMING',
      battleAlignSub: 'Aligning challengers for 1v1 elimination...',
      battleClashEyebrow: '1v1 BALL CLASH GAUNTLET',
      battleFinalBadge: 'FINAL 1v1 CLASH',
      battleRoundPrefix: 'CLASH',
      battleChallengersLabel: 'CHALLENGERS',
      battleSurvivorsLeft: 'SURVIVORS LEFT',
      battleEliminated: 'ELIMINATED',
      battleAdvances: 'ADVANCES!',
      battleLastStandingFlash: 'LAST BALL STANDING!',
      battleLastStandingBadge: 'LAST BALL STANDING',
      battleSurvivedTemplate: 'SURVIVED {n} CLASHES',
      battleSurvivedSingle: 'SURVIVED 1 CLASH',
      battleSoleChallenger: 'SOLE CHALLENGER CROWNED',
      officialWinner: 'OFFICIAL WINNER',
      prizeSubtitle: '12 MONTHS TELEGRAM PREMIUM',
      youWonBadge: 'CONGRATULATIONS — YOUR PLANET WON',
      openTelegram: 'Open',
      copyProof: 'Copy Winner Proof',
      proofCopied: 'Proof Copied',
      replayCeremony: 'Replay Battle',
      view3dScene: 'Explore 3D Supernova',
      totalEntrants: 'Eligible Pool',
      drawTime: 'Draw Time (MMT)',
      drawHash: 'Verifiable SHA-256 Hash',
      noEntrantsTitle: 'No Eligible Entrants',
      noEntrantsBody: 'Zero eligible entries were recorded before the T-15s cutoff.',
      simulationNotice: 'Local rehearsal preview — live Firebase data untouched.',
      returnToLive: 'Return to Live Countdown',
      disqualifiedSkippedNote: 'ineligible Premium handle(s) transparently excluded',
    },
    fairness: {
      title: 'Provably Fair & Anti-Cheat',
      subtitle: 'Deterministic cryptographic draw verified identically on every device.',
      antiCheatHeading: 'Fair-Play Protections',
      ruleUniqueTitle: 'Unique Normalized Telegram Handle',
      ruleUniqueDesc:
        'Links like t.me/Name, @NAME, and name collapse to one canonical lowercase handle so nobody can enter twice.',
      ruleDeviceTitle: '1-Entry-Per-Device Lock',
      ruleDeviceDesc:
        'Atomic server-side device hash lock prevents duplicate entries from the same device or page reload.',
      ruleNonPremiumTitle: 'Non-Premium Eligibility Verification',
      ruleNonPremiumDesc:
        'Reserved exclusively for non-Premium accounts. Existing Premium accounts are checked & removed before 12:00 AM MMT, and any Premium winner is transparently skipped to the next deterministic SHA-256 draw.',
      ruleClockTitle: 'Server-Synced MMT Cutoff',
      ruleClockDesc:
        'Countdown syncs to server time (UTC+6:30). Submissions lock strictly at T-15s before 00:00:00 MMT.',
      formulaHeading: 'Deterministic SHA-256 Selection',
      formulaDesc:
        'All eligible entries are sorted by (createdAtMs ASC, username ASC), hashed via SHA-256 with the draw timestamp to deterministically seed the 1v1 Battle Lineup and every clash winner — identical across every device.',
      liveProofHeading: 'Draw Verification Record',
      pendingDraw:
        'The verifiable SHA-256 Draw Hash publishes automatically at 00:00:00 MMT once entries lock and the draw completes.',
      copyHash: 'Copy Hash',
      copied: 'Copied',
      totalCounted: 'Eligible',
      winnerIndex: 'Index',
      disqualifiedCount: 'Skipped',
      close: 'Close',
    },
    admin: {
      title: 'Organizer Control Deck',
      subtitle: 'INFERNO X Live Event Console',
      pinPromptTitle: 'Organizer PIN Required',
      pinPromptDesc:
        'Enter the organizer PIN to unlock local simulation, eligibility controls, passcode settings, and entry management.',
      pinPlaceholder: 'Enter organizer PIN',
      unlockButton: 'Unlock Console',
      invalidPin: 'Invalid PIN. Try again.',
      lockButton: 'Lock',
      simHeading: 'Final 15s Rehearsal (Local Only)',
      simDesc:
        'Preview 15s -> 10..1 -> 1v1 Ball Clash Gauntlet -> Coronation locally without writing to Firebase.',
      simRunLive: 'Simulate 15s (Live Pool)',
      simRunMock: 'Simulate 15s (24 Demo Users)',
      simReset: 'Reset to Live Countdown',
      simActiveNotice: 'Simulation is currently active on this device only.',
      eligibilityHeading: 'Winner & Premium Disqualification',
      disqualifyWinnerBtn: 'Disqualify Winner (Has Premium) → Next Fair Draw',
      disqualifySuccess: 'Winner disqualified — deterministic next winner crowned',
      disqualifiedListLabel: 'Disqualified handles (excluded from draw)',
      restoreHandle: 'Restore',
      passcodeHeading: 'Group Passcode Gate',
      passcodeEnableLabel: 'Require group passcode to enter',
      passcodeNewPlaceholder: 'Set new secret passcode',
      passcodeSave: 'Save Passcode Settings',
      passcodeSaved: 'Passcode config updated',
      targetHeading: 'Draw Target Override',
      targetTonight: 'Tonight 12:00 AM MMT',
      targetPlus2m: '+2 Min Test',
      targetCustomSave: 'Apply Custom Time',
      targetSaved: 'Draw time updated',
      entriesHeading: 'Live Entries',
      searchPlaceholder: 'Search @username...',
      exportCsv: 'Export CSV',
      clearAll: 'Clear All',
      clearConfirm: 'Confirm Clear All',
      clearCancel: 'Cancel',
      deleteEntry: 'Remove',
      rejectPremiumBtn: 'Reject (Already Premium) & Unlock Device',
      rejectPremiumShort: 'Premium',
      rejectedPremiumListLabel: 'Rejected Premium handles (blocked from re-entry)',
      openWinnerTg: 'Open Winner in Telegram',
      noMatches: 'No matching entries',
      demoModeWarning: 'Running in Local Demo Mode (changes saved locally in browser).',
      close: 'Close',
    },
  },
  my: {
    brand: {
      name: 'INFERNO X',
      prizeShort: '၁၂ လ PREMIUM',
      prizeFull: '၁၂ လစာ TELEGRAM PREMIUM ဆုကြီး',
      liveTag: 'တိုက်ရိုက်',
      simulationTag: 'အစမ်းကြည့်',
      demoTag: 'ဒေမို',
    },
    header: {
      entrantsLabel: 'ပါဝင်သူ',
      entrantsShort: 'ဦး',
      soundOn: 'အသံဖွင့်ထားသည်',
      soundOff: 'အသံပိတ်ထားသည်',
      soundEnableHint: 'တိုက်ရိုက်အသံ ဖွင့်ရန်နှိပ်ပါ',
      fairnessLabel: 'တရားမျှတမှု',
      fairnessShort: 'မျှတမှု',
      switchLangAria: 'Switch language to English',
    },
    countdown: {
      liveDrawAt: 'တိုက်ရိုက်မဲဖောက်ချိန် • ည ၁၂:၀၀ MMT',
      tonightMmt: 'ဒီဇင်ဘာ ၂၃ • ၀၀:၀၀ MMT',
      entriesLockIn: 'မဲမဖောက်မီ ၁၅ စက္ကန့်အလိုတွင် စာရင်းပိတ်ပါမည်',
      entriesLockedBanner: 'စာရင်းပိတ်ပြီး — မဲဖောက်တော့မည်',
      ignitionLabel: 'နောက်ဆုံး ၁၀ မိနစ် အရှိန်မြှင့်နေသည်',
      hyperdriveLabel: 'နောက်ဆုံး ၆၀ စက္ကန့် အထူးစတင်နေသည်',
      finalSecondsLabel: 'မဲဖောက်တော့မည်',
      rouletteLabel: '၁ ဦးချင်း ဂြိုဟ်လုံးတိုက်ပွဲ ကျင်းပနေပါသည်',
      drawCompleteLabel: 'မဲဖောက်မှု ပြီးဆုံးပြီး ကံထူးရှင် ထွက်ပေါ်ပါပြီ',
      hours: 'နာရီ',
      minutes: 'မိနစ်',
      seconds: 'စက္ကန့်',
      previewModeBadge: 'အစမ်းမဲဖောက်ပြသမှု',
      exitPreview: 'ပြန်ထွက်ရန်',
    },
    dock: {
      inputPlaceholder: '@username / t.me/...',
      passcodePlaceholder: 'ဂရု(ပ်) လျှို့ဝှက်ကုဒ်',
      passcodeLabel: 'ဂရု(ပ်) လျှို့ဝှက်ကုဒ် ထည့်သွင်းပါ',
      joinButton: 'ပါဝင်မည်',
      joiningButton: 'ထည့်သွင်းနေသည်...',
      helperDefault: 'ဖုန်းတစ်လုံးလျှင် တစ်ကြိမ်သာ • Premium မရှိသူများအတွက်သာ',
      enteringAs: 'ပါဝင်မည့်အမည်',
      lockedInOrbit: 'ဂြိုဟ်ပတ်လမ်းထဲ ရောက်ရှိပြီး',
      entryNumber: 'အမှတ်စဉ်',
      locatePlanet: 'ကျွန်ုပ်၏ဂြိုဟ် ရှာရန်',
      locatingPlanet: 'ရှာဖွေနေသည်...',
      entriesLockedTitle: 'စာရင်းပိတ်ပြီး — တိုက်ရိုက်မဲဖောက်မှုကို စောင့်ကြည့်ပါ',
      entriesLockedSubtitle:
        '၁၅ စက္ကန့်အလို စာရင်းပိတ်ပြီးဖြစ်သည်။ ည ၁၂:၀၀ MMT တွင် အလိုအလျောက် မဲဖောက်ပါမည်။',
      yourSpotLocked: 'သင့်အမည် စာရင်းသွင်းပြီး:',
      drawInProgressTitle: 'တရားဝင် ကံထူးရှင်ကို ရွေးချယ်နေပါသည်...',
      drawCompleteTitle: 'တရားဝင် ကံထူးရှင် ထွက်ပေါ်ပါပြီ',
      viewWinnerCard: 'ကံထူးရှင် သက်သေကြည့်ရန်',
      orbitHint: 'လှည့်ကြည့်ရန် ဆွဲပါ • ဂြိုဟ်များကို နှိပ်ကြည့်ပါ',
      noEntriesYet: 'ပထမဆုံး ပါဝင်သူ ဖြစ်လိုက်ပါ',
      nonPremiumCheckbox:
        'ဤအကောင့်တွင် Telegram Premium မရှိသေးကြောင်း အတည်ပြုပါသည် — Premium ရှိပြီးသားအကောင့်များကို ည ၁၂:၀၀ မတိုင်မီ စစ်ဆေးဖယ်ရှားပါမည်',
      nonPremiumRequiredError:
        'ပါဝင်ရန် Telegram Premium မရှိသေးကြောင်း အမှန်ခြစ်၍ အတည်ပြုပေးပါ။',
      removedEntryTitle: 'သင့်စာရင်းကို ဖယ်ရှားလိုက်ပါပြီ',
      removedEntryBody:
        'အကောင့်သည် သတ်မှတ်ချက်နှင့်မကိုက်ညီပါ သို့မဟုတ် Telegram Premium ရှိပြီးသားဖြစ်နေပါသည်။',
      premiumRejectedBannerEn:
        'already has Telegram Premium. Your device has been unlocked — please enter a non-Premium Telegram account.',
      premiumRejectedBannerMy:
        'တွင် Telegram Premium ရှိပြီးသားဖြစ်၍ ဖယ်ရှားလိုက်ပါပြီ — Premium မရှိသေးသော အခြား Telegram အကောင့်တစ်ခု ထပ်မံထည့်သွင်းနိုင်ပါသည်။',
      premiumAlreadyRejectedInline:
        'တွင် Telegram Premium ရှိပြီးသားဖြစ်၍ ဖယ်ရှားထားပါသည်။ Premium မရှိသေးသော အခြားအကောင့် ထည့်သွင်းပါ။',
      dismissNotice: 'ပိတ်ရန်',
    },
    tooltip: {
      entryBadge: 'အမှတ်စဉ်',
      yourPlanet: 'သင့်ဂြိုဟ်',
      joinedAt: 'စာရင်းသွင်းချိန်',
      openTelegram: 'Telegram တွင်ဖွင့်ရန်',
      close: 'ပိတ်ရန်',
    },
    winner: {
      rouletteEyebrow: 'တရားမျှတသော တိုက်ရိုက်မဲဖောက်မှု',
      rouletteSub: 'SHA-256 စနစ်ဖြင့် ကံထူးရှင် ရွေးချယ်နေသည်...',
      lockingTarget: 'ကံထူးရှင် ရွေးချယ်အတည်ပြုနေသည်',
      battleAlignEyebrow: 'တိုက်ပွဲဝင်များ စီတန်းနေပါသည်',
      battleAlignSub: '၁ ဦးချင်း ယှဉ်ပြိုင်ရန် ပါဝင်သူအားလုံး ပြင်ဆင်နေသည်...',
      battleClashEyebrow: '၁ ဦးချင်း ဂြိုဟ်လုံးတိုက်ပွဲ',
      battleFinalBadge: 'နောက်ဆုံး ဗိုလ်လုပွဲ 1v1',
      battleRoundPrefix: 'ပွဲစဉ်',
      battleChallengersLabel: 'ဦး ပါဝင်ယှဉ်ပြိုင်',
      battleSurvivorsLeft: 'ဦး ကျန်ရှိသည်',
      battleEliminated: 'ထွက်ခွာသွားပြီ',
      battleAdvances: 'နောက်တစ်ဆင့် တက်သွားပြီ!',
      battleLastStandingFlash: 'နောက်ဆုံးကျန်ရှိသူ အနိုင်ရပြီ!',
      battleLastStandingBadge: 'နောက်ဆုံးကျန်ရှိသော အနိုင်ရသူ',
      battleSurvivedTemplate: 'ပွဲစဉ် {n} ပွဲ အနိုင်ရခဲ့သည်',
      battleSurvivedSingle: 'ပွဲစဉ် ၁ ပွဲ အနိုင်ရခဲ့သည်',
      battleSoleChallenger: 'တစ်ဦးတည်းသော ပါဝင်သူ ကံထူးရှင်',
      officialWinner: 'တရားဝင် ကံထူးရှင်',
      prizeSubtitle: '၁၂ လစာ TELEGRAM PREMIUM ဆုကြီး',
      youWonBadge: 'ဂုဏ်ယူပါတယ် — သင် ကံထူးသွားပါပြီ',
      openTelegram: 'ဖွင့်ရန်',
      copyProof: 'သက်သေကူးယူရန်',
      proofCopied: 'ကူးယူပြီးပါပြီ',
      replayCeremony: 'တိုက်ပွဲ ပြန်ကြည့်ရန်',
      view3dScene: '3D မြင်ကွင်းကြည့်ရန်',
      totalEntrants: 'အကျုံးဝင် ပါဝင်သူ',
      drawTime: 'မဲဖောက်ချိန် (MMT)',
      drawHash: 'SHA-256 စစ်ဆေးနိုင်သော ကုဒ်',
      noEntrantsTitle: 'အကျုံးဝင် ပါဝင်သူ မရှိသေးပါ',
      noEntrantsBody: 'စာရင်းမပိတ်မီ အကျုံးဝင် ပါဝင်သူ စာရင်းမရှိပါ။',
      simulationNotice: 'အစမ်းကြည့်ရှုမှုသာ ဖြစ်ပါသည် — တကယ့်စာရင်းကို မထိခိုက်ပါ။',
      returnToLive: 'တိုက်ရိုက်အချိန်သို့ ပြန်သွားရန်',
      disqualifiedSkippedNote: 'ဦး (Premium ရှိပြီးသူများကို ဖယ်ထုတ်ပြီး)',
    },
    fairness: {
      title: 'တရားမျှတမှုနှင့် စစ်ဆေးနိုင်မှု',
      subtitle: 'ဖုန်းတိုင်းတွင် တူညီသော ရလဒ်ထွက်ပေါ်စေသည့် SHA-256 မဲဖောက်စနစ်။',
      antiCheatHeading: 'လိမ်လည်မှု ကာကွယ်ရေးစနစ်',
      ruleUniqueTitle: 'တစ်ဦးလျှင် Username တစ်ခုသာ',
      ruleUniqueDesc:
        't.me/Name၊ @NAME နှင့် name အားလုံးကို တူညီသောအမည်တစ်ခုတည်းအဖြစ် စစ်ဆေးပြီး နှစ်ခါထည့်ခွင့်မပြုပါ။',
      ruleDeviceTitle: 'ဖုန်းတစ်လုံးလျှင် တစ်ကြိမ်သာ',
      ruleDeviceDesc:
        'ဆာဗာဘက်မှ Device Lock စနစ်ဖြင့် ဖုန်းတစ်လုံးတည်းမှ ထပ်မံစာရင်းသွင်းခြင်းကို တားဆီးထားသည်။',
      ruleNonPremiumTitle: 'Telegram Premium မရှိသေးသူများအတွက်သာ',
      ruleNonPremiumDesc:
        'Premium ရှိပြီးသားအကောင့်များကို ည ၁၂:၀၀ မတိုင်မီ စစ်ဆေးဖယ်ရှားပြီး၊ ကံထူးရှင်တွင် Premium ရှိနေပါက SHA-256 စနစ်ဖြင့် နောက်တစ်ဦးကို ပွင့်လင်းမြင်သာစွာ ပြောင်းရွေးပါမည်။',
      ruleClockTitle: 'ဆာဗာအချိန် MMT အတိအကျ',
      ruleClockDesc:
        'မြန်မာစံတော်ချိန် (UTC+6:30) နှင့် ချိတ်ဆက်ထားပြီး ည ၁၂:၀၀ မတိုင်မီ ၁၅ စက္ကန့်အလိုတွင် စာရင်းပိတ်ပါသည်။',
      formulaHeading: 'SHA-256 တွက်ချက်ပုံ',
      formulaDesc:
        'အကျုံးဝင် ပါဝင်သူအားလုံးကို အချိန်နှင့် အမည်အစဉ်လိုက်စီပြီး မဲဖောက်ချိန်နှင့်ပေါင်းကာ SHA-256 ဖြင့် ၁ ဦးချင်း တိုက်ပွဲအစီအစဉ်နှင့် ကံထူးရှင်ကို ဖုန်းတိုင်းတူညီစွာ တွက်ချက်ရွေးချယ်ပါသည်။',
      liveProofHeading: 'မဲဖောက်မှု သက်သေမှတ်တမ်း',
      pendingDraw:
        'ည ၁၂:၀၀ MMT မဲဖောက်ပြီးသည်နှင့် စစ်ဆေးနိုင်သော SHA-256 ကုဒ်ကို ဤနေရာတွင် အလိုအလျောက် ဖော်ပြပါမည်။',
      copyHash: 'ကုဒ်ကူးယူရန်',
      copied: 'ကူးယူပြီး',
      totalCounted: 'အကျုံးဝင်',
      winnerIndex: 'နံပါတ်',
      disqualifiedCount: 'ဖယ်ထုတ်',
      close: 'ပိတ်ရန်',
    },
    admin: {
      title: 'ပွဲစီစဉ်သူ ထိန်းချုပ်ခန်း',
      subtitle: 'INFERNO X တိုက်ရိုက်ထိန်းချုပ်မှု',
      pinPromptTitle: 'စီစဉ်သူ PIN ထည့်သွင်းပါ',
      pinPromptDesc:
        'အစမ်းမဲဖောက်ခြင်း၊ ကံထူးရှင်စီမံခန့်ခွဲမှု၊ လျှို့ဝှက်ကုဒ်နှင့် စာရင်းစီမံခန့်ခွဲမှုများအတွက် PIN ထည့်ပါ။',
      pinPlaceholder: 'PIN ထည့်သွင်းပါ',
      unlockButton: 'ဖွင့်မည်',
      invalidPin: 'PIN မှားယွင်းနေပါသည်။ ထပ်မံကြိုးစားပါ။',
      lockButton: 'ပိတ်မည်',
      simHeading: 'နောက်ဆုံး ၁၅ စက္ကန့် အစမ်းကြည့်ရန်',
      simDesc:
        'Firebase စာရင်းကို မထိခိုက်ဘဲ ၁၅ စက္ကန့် -> ၁၀..၁ -> ၁ ဦးချင်း ဂြိုဟ်လုံးတိုက်ပွဲ -> ကံထူးရှင်ကြေညာမှုကို အစမ်းကြည့်နိုင်သည်။',
      simRunLive: '၁၅ စက္ကန့် အစမ်း (လက်ရှိစာရင်း)',
      simRunMock: '၁၅ စက္ကန့် အစမ်း (နမူနာ ၂၄ ဦး)',
      simReset: 'တိုက်ရိုက်အချိန်သို့ ပြန်သွားမည်',
      simActiveNotice: 'လက်ရှိတွင် သင့်ဖုန်းပေါ်၌သာ အစမ်းပြသနေပါသည်။',
      eligibilityHeading: 'ကံထူးရှင်နှင့် Premium စစ်ဆေးမှု',
      disqualifyWinnerBtn: 'ကံထူးရှင်ကို ဖယ်ထုတ်မည် (Premium ရှိပြီး) → နောက်တစ်ဦးရွေးရန်',
      disqualifySuccess:
        'ကံထူးရှင်ကို ဖယ်ထုတ်ပြီး နောက်ထပ်တရားမျှတသော ကံထူးရှင်ကို ရွေးချယ်ပြီးပါပြီ',
      disqualifiedListLabel: 'ဖယ်ထုတ်ထားသော အမည်များ',
      restoreHandle: 'ပြန်ထည့်မည်',
      passcodeHeading: 'ဂရု(ပ်) လျှို့ဝှက်ကုဒ် ထိန်းချုပ်မှု',
      passcodeEnableLabel: 'ပါဝင်ရန် လျှို့ဝှက်ကုဒ် တောင်းမည်',
      passcodeNewPlaceholder: 'လျှို့ဝှက်ကုဒ်အသစ် ထည့်ပါ',
      passcodeSave: 'သိမ်းဆည်းမည်',
      passcodeSaved: 'လျှို့ဝှက်ကုဒ် ပြင်ဆင်ပြီးပါပြီ',
      targetHeading: 'မဲဖောက်မည့်အချိန် ပြင်ဆင်ရန်',
      targetTonight: 'ယနေ့ည ၁၂:၀၀ MMT',
      targetPlus2m: '+၂ မိနစ် စမ်းသပ်',
      targetCustomSave: 'အချိန်သတ်မှတ်မည်',
      targetSaved: 'မဲဖောက်ချိန် ပြောင်းလဲပြီးပါပြီ',
      entriesHeading: 'စာရင်းသွင်းထားသူများ',
      searchPlaceholder: '@username ရှာဖွေရန်...',
      exportCsv: 'CSV ထုတ်မည်',
      clearAll: 'အားလုံးဖျက်မည်',
      clearConfirm: 'ဖျက်ရန် အတည်ပြုမည်',
      clearCancel: 'မဖျက်တော့ပါ',
      deleteEntry: 'ဖျက်ရန်',
      rejectPremiumBtn: 'Premium ရှိပြီး (ဖယ်ရှားပြီး စက်ပြန်ဖွင့်မည်)',
      rejectPremiumShort: 'Premium',
      rejectedPremiumListLabel: 'Premium ရှိပြီး၍ ပိတ်ထားသော အမည်များ',
      openWinnerTg: 'ကံထူးရှင်ကို Telegram တွင်ဖွင့်ရန်',
      noMatches: 'ရှာဖွေမှုနှင့် ကိုက်ညီသူ မရှိပါ',
      demoModeWarning: 'ဒေမိုမုဒ်ဖြင့် လုပ်ဆောင်နေပါသည် (ဘရောက်ဆာတွင်သာ သိမ်းဆည်းမည်)။',
      close: 'ပိတ်ရန်',
    },
  },
};
