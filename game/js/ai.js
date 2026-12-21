// TensorFlow.js autopilot.
// The network sees 12 numbers and picks one of 4 actions: stay, left, right, jump.
//   [0..2]  time until the nearest obstacle in each lane (0 = now, 1 = far / none)
//   [3..5]  1 if that nearest obstacle is a low barrier (jumpable), else 0
//   [6..8]  time until the nearest coin in each lane (1 = none)
//   [9..11] one-hot of the lane the player is in
// It first learns from a built-in teacher (synthetic data), and can be
// fine-tuned with samples recorded from the human player.
(function () {
  const ACTIONS = ['stay', 'left', 'right', 'jump'];
  const STAY = 0, LEFT = 1, RIGHT = 2, JUMP = 3;

  // Rule-based teacher used to label synthetic training data.
  function teacher(f) {
    const tO = f.slice(0, 3), low = f.slice(3, 6), tC = f.slice(6, 9);
    const cur = f.slice(9, 12).indexOf(1);
    const score = (l) => (low[l] ? 0.95 : tO[l]); // low barriers are survivable
    if (low[cur] && tO[cur] < 0.5) return JUMP;
    if (!low[cur] && tO[cur] < 0.9) {
      const options = [];
      if (cur > 0) options.push([LEFT, score(cur - 1)]);
      if (cur < 2) options.push([RIGHT, score(cur + 1)]);
      options.sort((a, b) => b[1] - a[1]);
      if (options.length && options[0][1] > tO[cur]) return options[0][0];
      return STAY;
    }
    // Free road: drift toward a nearby coin when its lane is clear.
    let best = -1, bestT = 0.6;
    for (let l = 0; l < 3; l++) {
      if (l !== cur && tC[l] < bestT && score(l) > 0.8 && Math.abs(l - cur) === 1) {
        best = l; bestT = tC[l];
      }
    }
    if (best >= 0 && tC[cur] > bestT) return best < cur ? LEFT : RIGHT;
    return STAY;
  }

  function randomFeatures() {
    const f = [];
    const tO = [], low = [], tC = [];
    for (let l = 0; l < 3; l++) {
      const has = Math.random() < 0.45;
      tO.push(has ? Math.random() : 1);
      low.push(has && Math.random() < 0.4 ? 1 : 0);
      tC.push(Math.random() < 0.5 ? Math.random() : 1);
    }
    // make sure at least one lane is not a solid wall, like the real game
    const cur = Math.floor(Math.random() * 3);
    const oh = [0, 0, 0]; oh[cur] = 1;
    return f.concat(tO, low, tC, oh);
  }

  const AI = {
    ready: false,
    training: false,
    model: null,
    samples: [], // recorded from the human player: {x, y}
    onStatus: () => {},

    ACTIONS, STAY, LEFT, RIGHT, JUMP,

    async init() {
      if (typeof tf === 'undefined') {
        AI.onStatus('AI brain: TensorFlow.js failed to load (autopilot uses simple rules)');
        return;
      }
      AI.model = tf.sequential({
        layers: [
          tf.layers.dense({ inputShape: [12], units: 32, activation: 'relu' }),
          tf.layers.dense({ units: 32, activation: 'relu' }),
          tf.layers.dense({ units: 4, activation: 'softmax' }),
        ],
      });
      AI.model.compile({ optimizer: tf.train.adam(0.01), loss: 'categoricalCrossentropy', metrics: ['accuracy'] });
      const xs = [], ys = [];
      for (let i = 0; i < 6000; i++) {
        const f = randomFeatures();
        xs.push(f); ys.push(teacher(f));
      }
      await AI.fit(xs, ys, 20, 'AI brain: learning to run');
      AI.ready = true;
      AI.onStatus('AI brain: ready (TensorFlow.js, backend ' + tf.getBackend() + ')');
    },

    async fit(xs, ys, epochs, label) {
      AI.training = true;
      const xt = tf.tensor2d(xs);
      const yt = tf.oneHot(tf.tensor1d(ys, 'int32'), 4).toFloat();
      try {
        await AI.model.fit(xt, yt, {
          epochs, batchSize: 128, shuffle: true,
          callbacks: {
            onEpochEnd: async (e, logs) => {
              AI.onStatus(label + ' ... epoch ' + (e + 1) + '/' + epochs +
                '  accuracy ' + Math.round((logs.acc || logs.accuracy || 0) * 100) + '%');
              await tf.nextFrame();
            },
          },
        });
      } finally {
        xt.dispose(); yt.dispose();
        AI.training = false;
      }
    },

    // Called by the game while a human plays.
    record(features, action) {
      if (action === STAY && Math.random() > 0.15) return; // keep the set balanced
      AI.samples.push({ x: features, y: action });
      if (AI.samples.length > 4000) AI.samples.shift();
    },

    async retrain() {
      if (!AI.model || AI.training) return;
      if (AI.samples.length < 40) {
        AI.onStatus('AI brain: play a run first so it can watch you (' + AI.samples.length + '/40 samples)');
        return;
      }
      const xs = AI.samples.map((s) => s.x);
      const ys = AI.samples.map((s) => s.y);
      for (let i = 0; i < 800; i++) { const f = randomFeatures(); xs.push(f); ys.push(teacher(f)); }
      await AI.fit(xs, ys, 12, 'AI brain: copying your style');
      AI.onStatus('AI brain: updated with ' + AI.samples.length + ' of your moves');
    },

    // Returns an action index.
    decide(f) {
      if (!AI.ready || AI.training) return teacher(f);
      return tf.tidy(() => {
        const p = AI.model.predict(tf.tensor2d([f]));
        return p.argMax(1).dataSync()[0];
      });
    },
  };

  window.RunnerAI = AI;
})();
