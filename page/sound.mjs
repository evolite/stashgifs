  // Browsers may keep a page silent until you click, tap or press a key on it (after a reload too). Posts try sound
  // first; when the browser refuses (or says up front it will), sound shows as off until the first click, tap or
  // key, which turns it on. The sound setting isn't changed.
  const silentUntilClick = () => {
    const policy = navigator.getAutoplayPolicy?.("mediaelement");
    return Boolean(policy) && policy !== "allowed" && navigator.userActivation?.hasBeenActive !== true;
  };
  const OWN_SOUND_KEYS = new Set(["m", "M"]);

  function useSound(settings) {
    const mode = soundMode(settings);
    const [wanted, setMuted] = useState(() => startsMuted(mode));
    useEffect(() => setMuted(startsMuted(mode)), [mode]);
    const [volume, setVolume] = useState(storedVolume);
    const [silent, setSilent] = useState(silentUntilClick);
    const silentNow = useRef(silent);
    silentNow.current = silent;
    useEffect(() => {
      if (!silent) return undefined;
      const heard = (event) => {
        if (event.type === "keydown" ? OWN_SOUND_KEYS.has(event.key) : event.target.closest?.('.sg-volume, [aria-label="Sound"]')) return;
        setSilent(false);
      };
      document.addEventListener("click", heard, true);
      document.addEventListener("keydown", heard, true);
      return () => {
        document.removeEventListener("click", heard, true);
        document.removeEventListener("keydown", heard, true);
      };
    }, [silent]);
    const changeVolume = useCallback((value) => {
      setSilent(false);
      setMuted(value === 0);
      rememberMuted(value === 0);
      if (value === 0) return;
      setVolume(value);
      localStorage.setItem(VOLUME_KEY, String(value));
    }, []);
    const toggleMute = useCallback(() => {
      if (silentNow.current) {
        setSilent(false);
        setMuted(false);
        rememberMuted(false);
        return;
      }
      setMuted((value) => {
        rememberMuted(!value);
        return !value;
      });
    }, []);
    const toast = api.hooks.useToast();
    const told = useRef(false);
    const soundBlocked = useCallback((error) => {
      setSilent(true);
      console.debug("StashGifs: the browser refused sound", {
        reason: error?.message, activated: navigator.userActivation?.hasBeenActive, policy: navigator.getAutoplayPolicy?.("mediaelement"),
      });
      if (told.current) return;
      told.current = true;
      (toast.toast || toast.success)("The browser turned the sound off. Tap the sound button to turn it back on.");
    }, [toast]);
    const muted = wanted || silent;
    return useMemo(() => ({ muted, volume, changeVolume, toggleMute, soundBlocked }), [muted, volume, changeVolume, toggleMute, soundBlocked]);
  }

  function SoundButton({ sound }) {
    const { muted, volume, changeVolume, toggleMute } = sound;
    return h("div", { className: "sg-side sg-volume" },
      h("div", { className: "sg-side-pop sg-volume-pop sg-glass" },
        h(Form.Control, {
          type: "range", min: 0, max: 1, step: 0.05, value: muted ? 0 : volume, "aria-label": "Volume",
          onChange: (event) => changeVolume(Number(event.target.value)),
        })),
      h(Button, {
        variant: "secondary", className: "minimal sg-icon-button", onClick: toggleMute,
        title: muted ? "Sound on (M)" : "Sound off (M)", "aria-label": "Sound", "aria-pressed": String(!muted),
      }, h(Icon, { icon: muted ? Solid.faVolumeXmark : Solid.faVolumeHigh })));
  }
