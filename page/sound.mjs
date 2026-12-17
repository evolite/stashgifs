  function useSound(settings) {
    const mode = soundMode(settings);
    const [muted, setMuted] = useState(() => startsMuted(mode));
    useEffect(() => setMuted(startsMuted(mode)), [mode]);
    const [volume, setVolume] = useState(storedVolume);
    const soundBlocked = useCallback(() => setMuted(true), []);
    const changeVolume = useCallback((value) => {
      setMuted(value === 0);
      rememberMuted(value === 0);
      if (value === 0) return;
      setVolume(value);
      localStorage.setItem(VOLUME_KEY, String(value));
    }, []);
    const toggleMute = useCallback(() => setMuted((value) => {
      rememberMuted(!value);
      return !value;
    }), []);
    return useMemo(() => ({ muted, volume, soundBlocked, changeVolume, toggleMute }), [muted, volume, soundBlocked, changeVolume, toggleMute]);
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
