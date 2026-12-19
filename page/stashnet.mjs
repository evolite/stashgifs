  // stashnet-client: start (kit/stashnet-client.js of the StashNet repo, copied by kit/sync.py: edit it there, not here)
  const STASHNET_PATH = "/plugins/stashnet";  // StashNet's page, for a link to it
  const STASHNET_DOCS = "https://evolite.github.io/stashnet/";
  const STASHNET_ASK = 'mutation StashNetAsk($args: Map) { runPluginOperation(plugin_id: "stashnet", args: $args) }';

  // { ask(args), health(), can(capability, minApi) } over `run(query, variables)`, which returns the mutation's
  // data (the tool-page kit's gql, or Apollo's client.mutate(...).then((r) => r.data)). health() is asked once and
  // shared until refresh is true; a failed ask isn't kept.
  function stashNetClient(run) {
    const ask = (args) => run(STASHNET_ASK, { args }).then((data) => data.runPluginOperation);
    let asked = null;
    const health = (refresh = false) => {
      if (refresh || !asked) asked = ask({ mode: "health" }).catch((e) => { asked = null; throw e; });
      return asked;
    };
    // whether StashNet's health answer offers a capability (a mode or a feature): detect features from the answer,
    // and only raise minApi for a change that breaks
    const can = (answer, capability, minApi = 2) =>
      (answer?.api ?? 0) >= minApi && (answer?.capabilities || []).includes(capability);
    return { ask, health, can };
  }

  // Every problem StashNet answers with (docs: developers/plugin-api-troubleshooting), in plain words with where to
  // fix it. The words name StashNet's own pages, so any plugin can show them.
  const STASHNET_PROBLEMS = {
    needs_numpy: ["StashNet couldn't install numpy, which it needs. It installs it once, with internet.", "getting-started/installation/"],
    ml_unreachable: ["StashNet can't reach the ML server. Is it running? Its address is in StashNet's plugin settings.", "getting-started/configuration/"],
    faces_model: ["The ML server can't run the performer model.", "getting-started/configuration/"],
    search_model: ["The ML server can't run the search model.", "getting-started/configuration/"],
    ocr_model: ["The ML server can't run the text reading model. Update it.", "features/text-reading/"],
    gallery_empty: ["StashNet has learned no performers yet. Run Update performer gallery on the StashNet page, or add a performer index.", "features/performers/"],
    not_learned: ["StashNet doesn't know this performer's face yet. Give them a clear profile picture or add them to scenes, then run Update performer gallery on the StashNet page.", "features/performers/"],
    no_face: ["No face is clear enough in this picture.", "features/performers/"],
    index_empty: ["StashNet has indexed nothing yet. Run Update search index on the StashNet page.", "features/similar/"],
    nothing_liked: ["Nothing rated, O-counted or hearted is in StashNet's search index yet.", "features/similar/#for-you"],
    unknown_tag: ["Stash has no tag by that name or alias. Check the spelling.", "features/tag-review/"],
    too_few: ["Fewer than 10 scenes, markers and images with this tag are in StashNet's search index: too little to learn from. Pick a tag with more, or run Update search index on the StashNet page.", "features/tag-review/"],
    has_markers: ["This scene already has markers. Suggestions are only made for scenes without.", null],
    no_examples: ["Nothing with this tag is in StashNet's search index, so there is nothing to learn from. Tag some scenes or add markers, then run Update search index on the StashNet page.", "features/tag-review/"],
    unreadable: ["No picture can be read from this item: its file is gone or broken.", null],
    not_indexed: ["This was added since StashNet's last index update. Run Update search index on the StashNet page.", "features/similar/"],
    not_video: ["This is a still image, or a scene without a file.", null],
    ocr_off: ["Text reading is off. Turn it on under Features on the StashNet page.", "features/text-reading/"],
    faces_off: ["Performers is off. Turn it on under Features on the StashNet page.", "features/performers/"],
    search_off: ["Visual search is off. Turn it on under Features on the StashNet page.", "features/similar/"],
    nothing_read: ["StashNet hasn't read any text yet. Run Read text on the StashNet page.", "features/text-reading/"],
    not_read: ["This was added or changed since StashNet last read text. Run Read text on the StashNet page.", "features/text-reading/"],
    too_long: ["This is longer than Text reading's longest scene or clip, so its text isn't read.", "features/text-reading/"],
    type_not_indexed: ["That kind isn't in StashNet's search index. Add it under Features → Visual search → Index.", "features/similar/"],
    index_unreachable: ["Couldn't download the index. Check the link.", "developers/index-format/"],
    not_an_index: ["That file isn't a performer index or a catalog.", "developers/index-format/"],
    wrong_model: ["That index was made with another model, so StashNet can't use it.", "developers/index-format/"],
    index_damaged: ["The download was damaged: it doesn't match the catalog. Try again later.", "developers/index-format/"],
    site_taken: ["Another performer index already uses that site.", "developers/index-format/"],
    catalog_unreachable: ["That catalog can't be reached right now, or isn't a catalog. Try again later.", "developers/index-format/"],
    not_removable: ["StashNet didn't add that folder, so it leaves it alone. Remove it by hand.", "developers/index-format/"],
    not_a_url: ["That isn't a web address: it starts with http:// or https://.", null],
  };

  // { text, docs } for a problem StashNet answered with; one it doesn't know yet (a newer StashNet) gets a general
  // sentence and the troubleshooting page, never the code itself
  function stashNetProblem(problem) {
    const [text, docs] = STASHNET_PROBLEMS[problem] || ["StashNet can't answer this right now. Its page says why.", "developers/plugin-api-troubleshooting/"];
    return { text, docs: docs && `${STASHNET_DOCS}${docs}` };
  }
  // stashnet-client: end

  const stashNetQueries = new Map();
  const stashNets = new WeakMap();
  function stashNetOf(client) {
    if (!stashNets.has(client)) {
      stashNets.set(client, stashNetClient((query, variables) => {
        if (!stashNetQueries.has(query)) stashNetQueries.set(query, gql(query));
        return client.mutate({ mutation: stashNetQueries.get(query), variables }).then((result) => result.data);
      }));
    }
    return stashNets.get(client);
  }
  const STASHNET_WAIT_MS = 60000;
  const askStashNet = (client, args) => {
    let timer;
    const late = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("StashNet didn't answer. Check that it's running in Stash, then try again.")), STASHNET_WAIT_MS);
    });
    return Promise.race([stashNetOf(client).ask(args), late]).finally(() => clearTimeout(timer));
  };
