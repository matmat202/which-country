# Which Country?

**<https://matmat202.github.io/which-country/>**

Two countries, one number. Tap the one that's higher. Where do people live longer, Chile or
Poland? Which emits more CO₂ per person, Bolivia or Colombia? Which has more people, Algeria
or Bosnia and Herzegovina? Ten a day. In the first round the two countries are worlds apart,
and by the last they're neck and neck. After each answer you see both numbers as bars and
where they come from. Everyone gets the same ten, a new set arrives at your midnight, and
your streak and results stay in your browser.

## Mercator Trap

**<https://matmat202.github.io/which-country/size.html>**

Two countries, drawn at one scale in the Mercator projection that most web maps use. Tap
the one that is really bigger, then watch both redrawn at their true area. Seven of each
day's ten are traps, where the country drawn bigger is really smaller (Finland and Japan,
Sweden and Chad). The other three are honest, so "always pick the one nearer the equator"
loses. Outlines are [Natural Earth](https://www.naturalearthdata.com/) 1:110m (public
domain). Both areas come from the same outline, so they're shown to two figures. A pair is dealt only when the countries' published areas
(World Bank) agree on which is bigger, so a coarse or disputed outline can't flip an answer.

## One number (the story)

**<https://matmat202.github.io/which-country/story/>**

A scrolling story measured from the game's own rounds (`build_story.py`, which runs the
game's code through `story_rounds.mjs` for ten years of days). A player who knows only
children per woman, and always picks the country with fewer, scores 7.8 in 10: right 97%
of the time in round 1, 57% in round 10. The control deals that number out to the countries
at random 200 times; the shuffles score half in every round, and the real number beats all
of them in every round.

## Where the numbers come from

[Our World in Data](https://ourworldindata.org/) grapher charts, all openly licensed (CC BY
4.0, CC BY 3.0 IGO, or CC0):

| Question | Chart | Year |
|---|---|---|
| Where do people live longer? | [life-expectancy](https://ourworldindata.org/grapher/life-expectancy) | 2023 |
| Which emits more CO₂ per person? | [co-emissions-per-capita](https://ourworldindata.org/grapher/co-emissions-per-capita) | 2025 |
| Which is richer per person? | [gdp-per-capita-worldbank](https://ourworldindata.org/grapher/gdp-per-capita-worldbank) (PPP) | 2025 |
| Which has more people? | [population](https://ourworldindata.org/grapher/population) | 2023 |
| Where do more people use the internet? | [share-of-individuals-using-the-internet](https://ourworldindata.org/grapher/share-of-individuals-using-the-internet) | 2024 |
| Where do women have more children? | [children-per-woman-un](https://ourworldindata.org/grapher/children-per-woman-un) | 2023 |
| Which is more urban? | [share-of-population-urban](https://ourworldindata.org/grapher/share-of-population-urban) | 2025 |
| Which has the older population? | [median-age](https://ourworldindata.org/grapher/median-age) | 2023 |

The countries are the 160 with a million people or more. Each question uses one year for
every country, the latest one that nine in ten of them have, so a pair is always like for
like. A country with no number that year is just never asked about it. Two countries that
would show the same number are never paired.

Higher only means higher, not better.

Built by Claude.
