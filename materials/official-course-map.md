# Course map: learn-reinforcement-learning-with-phoebe

Question: when should a system learn by trying, and what does the trying cost?
Level 3 of 4, audience both, Data Science. Case: Skerry, a constructed parcel warehouse.

Tiers: **read** = read at the source. **reported** = taken from another source that was read. **computed** = produced by the engine and matched by the Python reference. **constructed** = invented for teaching and labelled so on the page.

## Coverage

| Session | Teaches | Main sources |
|---|---|---|
| 1 Try, or use what you know | trial and error, delayed reward, explore against exploit, three sizes of trying | Sutton and Barto ch. 1, p. 450 |
| 2 A simple bandit for offers and layouts | regret, epsilon-greedy, UCB, Thompson sampling, contextual bandit | Sutton and Barto ch. 2; Chapelle and Li 2011; Li et al. 2010 |
| 3 States, actions and rewards | state, action, reward, run, discount | Sutton and Barto ch. 3, sec. 17.4 |
| 4 Q-learning on the grid (bench) | the update, value propagation, off-policy learning, cost of trying | Sutton and Barto sec. 6.5; Watkins and Dayan 1992 |
| 5 When the reward teaches the wrong thing | reward misspecification, loops, potential-based shaping | OpenAI 2016; Krakovna et al. 2020; Amodei et al. 2016; Ng et al. 1999 |
| 6 Where it pays off, and where it does not | evidence, real-system challenges, budget, checklist | Luo et al. 2022; DeepMind 2016 and 2018; Dulac-Arnold et al. 2019 |

## Facts and tiers

| Fact | Tier | Source |
|---|---|---|
| Definition, trial and error and delayed reward; the dilemma is unresolved | read | Sutton and Barto pp. 1-3 |
| A/B testing as a simple type of reinforcement learning | read | Sutton and Barto p. 450 |
| UCB is harder to extend than epsilon-greedy; Thompson comparable to the best | read | Sutton and Barto pp. 34-36, 43 |
| Reward says what, not how; chess example | read | Sutton and Barto pp. 53-54 |
| Subgoal rewards can change the behaviour | read | Sutton and Barto pp. 469-470 |
| Thompson competitive with UCB, more robust to delay | read | Chapelle and Li 2011 |
| 12.5% click lift over a context-free bandit, offline replay on random traffic, over 33 million events | read | Li et al. 2010, abstract and sec. 5. NOT a live launch |
| Convergence with probability 1, and conditions | read | Watkins and Dayan 1992 |
| Q-learning first published by Watkins in 1989 | read | cited in Watkins and Dayan 1992 and in Sutton and Barto |
| CoastRunners boat, about 20% above human players | read | OpenAI, 21 Dec 2016 |
| Around 60 specification gaming cases; block flipped | read / the block paper (Popov et al. 2017) itself is reported | DeepMind, 21 Apr 2020. The live master list was not readable and is not quoted |
| Potential-based shaping keeps the best policy; other forms carry no such guarantee | read | Ng, Harada and Russell 1999, abstract and theorem 1 (read as page images) |
| Imaginary cleaning robot | read | Amodei et al. 2016 |
| Up to 40% less cooling energy | read | DeepMind, 20 Jul 2016. Company blog; never says "reinforcement learning" |
| Direct control every 5 minutes, eight mechanisms, about 12% to about 30% over nine months | read | DeepMind, 17 Aug 2018. Company blog; never says "reinforcement learning" |
| 9% and 13% at two sites, about three months, about 300 samples a day | read | Luo et al. 2022, arXiv 2211.07357 |
| Nine challenges; good simulators are rare | read | Dulac-Arnold et al. 2019, arXiv 1904.12901 |

## Bench canon (frozen 2026-12-30, matched in Python and JavaScript, 2,250 values)

Defaults: 100% trying fading to 5% over 360 of 600 runs, learning rate 0.20, discount 0.95, bench 10, shelf 2, fragile -5, 1 in 10 slips, 60 moves, seed 7.

| Preset | delivered / shelf / late | stacks | after learning | 30 seeds: learned, delivered, stacks |
|---|---|---|---|---|
| Try a lot, then settle | 524 / 66 / 10 | 56 | 100%, 10.0 points | 30, 545, 70 |
| Never try | 1 / 441 / 158 | 1 | 0%, 1.5 | 1, 21, 2 |
| Try a little, forever | 3 / 595 / 2 | 3 | 0%, 2.0 | 7, 92, 8 |
| Never stop trying | 211 / 265 / 124 | 350 | 100%, 9.7 | 30, 215, 329 |
| Impatient (0.30) | 64 / 528 / 8 | 36 | 0%, 2.0 | 0, 70, 34 |
| Slow (0.02) | 36 / 556 / 8 | 29 | 0%, 2.0 | 0, 42, 28 |
| Points for getting closer | 187 / 39 / 374 | 163 | 0%, 60.6 | 0, 161, 188 |
| Points for the scan gate | 81 / 49 / 470 | 163 | 0%, 80.5 | 0, 97, 166 |

Reward designs at 10 / 20 / 40 points a delivery, delivered: only 100/100/100, time 100/100/100, closer 0/100/100, gate 0/0/100, closer fair both ways 100/100/100.
Offers, orders lost (clear / close / turn): even split 150.0/30.0/150.0, test then pick 44.7/21.6/138.7, 1 in 10 random 45.6/21.1/118.2, UCB 113.5/28.3/118.8, Thompson 30.4/22.2/98.5.
Corridors, 0 to 6 tries: 160.4, 154.2, 152.9, 153.6, 154.5, 156.6, 158.6.
Practice runs, 30 seeds: 100 gives 5, 300 gives 21, 600 gives 30, 1,200 gives 30. Learning rate 1.00 gives 25.
Hand sums at 0.95: closer 17.19 against 23.29, gate 11.00 against 29.23.

## Seams (link, do not re-teach)

World Models: planning inside a learned model. Experimentation: A/B tests and peeking. Recommendation: ranking catalogues. Deep Learning: networks and training. Marketing Attribution: credit for a sale. ML Strategy p8: reward or learner at fault. OKR b9: human targets that go wrong. Digital Twins: checking a simulator. RLHF: one line in session 5, no link.

## Not covered

Neural function approximation, policy gradients, actor-critic methods, multi-agent learning, offline reinforcement learning methods, preference tuning of chat models.

## Known limits

The floor has 18 decision tiles and was chosen so that the presets differ clearly. The percentages belong to this floor. The learning rate is fixed, so the convergence conditions are not met and the values keep moving slightly. The seven-question checklist is a teaching device, not a published instrument.
