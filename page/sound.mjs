  // Browsers keep a page silent until you click, tap or press a key on it (after a reload too). Until then the page
  // shows sound as off; the first click, tap or key turns it on, without changing the sound setting.
  const silentUntilClick = () => navigator.userActivation?.hasBeenActive === false;
  const OWN_SOUND_KEYS = ["m", "M"];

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
        if (event.type === "keydown" ? OWN_SOUND_KEYS.includes(event.key) : event.target.closest?.(".sg-volume")) return;
        setSilent(false);
      };
      document.addEventListener("pointerdown", heard, true);
      document.addEventListener("keydown", heard, true);
      return () => {
        document.removeEventListener("pointerdown", heard, true);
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
    const muted = wanted || silent;
    return useMemo(() => ({ muted, volume, changeVolume, toggleMute }), [muted, volume, changeVolume, toggleMute]);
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
