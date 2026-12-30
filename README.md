<!-- learn-with-phoebe hub banner -->
> ### 📚 Part of [**Learn with Phoebe**](https://phoebefu6.github.io/learn-with-phoebe/)
> The shelf of 274 free, hands-on courses on AI, data, and the craft around them. **[Browse every course ↗](https://phoebefu6.github.io/learn-with-phoebe/)**
<!-- /learn-with-phoebe hub banner -->

# Learn Reinforcement Learning with Phoebe

Six 45-minute sessions on one question: when should a system learn by trying, and what does the trying cost?

1. Try, or use what you know
2. A simple bandit for offers and layouts
3. States, actions and rewards
4. Q-learning on the grid (the bench: real tabular Q-learning in the browser)
5. When the reward teaches the wrong thing
6. Where it pays off in a business, and where it does not

## Run it

Open `index.html` in a browser. There is nothing to install and nothing is sent anywhere.

## Check the numbers

The browser engine is `assets/rlg-live.js`. `materials/rlg_reference.py` computes the same results on its own, in plain Python (about 40 seconds).

```
python3 materials/rlg_reference.py > canon-python.json
node materials/rlg_canon.js > canon-node.json
python3 materials/compare-ladder.py canon-python.json canon-node.json
```

Add `--plant` to the last command to plant a small fault and see the comparison fail.

## Data and sources

No outside data is used. Skerry, its floor and its offers are constructed. Published papers and articles are named and linked on each page and are not reproduced here.

By Phoebe Fu.
