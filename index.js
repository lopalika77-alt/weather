const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const elements = {
    form: document.querySelector('#searchForm'),
    input: document.querySelector('#searchInput'),
    results: document.querySelector('#searchResults'),
    notice: document.querySelector('#notice'),
    city: document.querySelector('#currentCity'),
    region: document.querySelector('#currentRegion'),
    updated: document.querySelector('#updatedAt'),
    description: document.querySelector('#weatherDescription'),
    temperature: document.querySelector('#currentTemperature'),
    feelsLike: document.querySelector('#feelsLike'),
    icon: document.querySelector('#currentIcon'),
    todayHigh: document.querySelector('#todayHigh'),
    todayLow: document.querySelector('#todayLow'),
    todaySummary: document.querySelector('#todaySummary'),
    humidity: document.querySelector('#humidity'),
    wind: document.querySelector('#windSpeed'),
    precipitation: document.querySelector('#precipitationChance'),
    forecast: document.querySelector('#forecastGrid'),
    hourly: document.querySelector('#hourlyTrack'),
    locate: document.querySelector('#locateButton'),
    hourlyCaption: document.querySelector('#hourlyCaption'),
    summaryLabel: document.querySelector('#summaryLabel'),
    windDirection: document.querySelector('#windDirection'),
    windArrow: document.querySelector('#windArrow'),
    hero: document.querySelector('.weather-hero'),
    atmosphere: document.querySelector('#weatherAtmosphere'),
    localClock: document.querySelector('#localClock')
};

const weatherDescriptions = [
    { codes: [0], title: 'Ясно', icon: 'sun' },
    { codes: [1], title: 'Преимущественно ясно', icon: 'sun-cloud' },
    { codes: [2], title: 'Переменная облачность', icon: 'sun-cloud' },
    { codes: [3], title: 'Облачно', icon: 'cloud' },
    { codes: [45, 48], title: 'Туман', icon: 'fog' },
    { codes: [51, 53, 55, 56, 57], title: 'Морось', icon: 'rain' },
    { codes: [61, 63, 65, 66, 67, 80, 81, 82], title: 'Дождь', icon: 'rain' },
    { codes: [71, 73, 75, 77, 85, 86], title: 'Снег', icon: 'snow' },
    { codes: [95, 96, 99], title: 'Гроза', icon: 'storm' }
];

let searchTimer;
let searchController;
let weatherController;
let activeForecast;
let activePlace;
let activeTimezone = 'UTC';
let temperatureAnimation;

const windDirections = [
    { short: 'С', full: 'Север' },
    { short: 'ССВ', full: 'Северо-северо-восток' },
    { short: 'СВ', full: 'Северо-восток' },
    { short: 'ВСВ', full: 'Востоко-северо-восток' },
    { short: 'В', full: 'Восток' },
    { short: 'ВЮВ', full: 'Востоко-юго-восток' },
    { short: 'ЮВ', full: 'Юго-восток' },
    { short: 'ЮЮВ', full: 'Юго-юго-восток' },
    { short: 'Ю', full: 'Юг' },
    { short: 'ЮЮЗ', full: 'Юго-юго-запад' },
    { short: 'ЮЗ', full: 'Юго-запад' },
    { short: 'ЗЮЗ', full: 'Западо-юго-запад' },
    { short: 'З', full: 'Запад' },
    { short: 'ЗСЗ', full: 'Западо-северо-запад' },
    { short: 'СЗ', full: 'Северо-запад' },
    { short: 'ССЗ', full: 'Северо-северо-запад' }
];

function weatherForCode(code) {
    return weatherDescriptions.find((weather) => weather.codes.includes(code)) || {
        title: 'Переменная погода',
        icon: 'cloud'
    };
}

function weatherSvg(icon, size = 'normal') {
    const sun = '<circle class="sun-core" cx="45" cy="40" r="13"/><path class="sun-rays" d="M45 17v-6m0 58v-6M22 40h-6m58 0h-6M29 24l-4-4m40 40-4-4m0-32 4-4m-40 40 4-4"/>';
    const cloud = '<path class="cloud-shape" d="M31 63h30a14 14 0 0 0 .4-28 19 19 0 0 0-36.2 5.2A11.5 11.5 0 0 0 31 63Z"/>';
    const rain = '<path class="rain-drop" d="m33 70-3 7m17-7-3 7m17-7-3 7"/>';
    const snow = '<path class="snowflake" d="M32 70v11m-5.5-8 11 5m0-5-11 5m24-8v11m-5.5-8 11 5m0-5-11 5"/>';
    let shapes = cloud;

    if (icon === 'sun') shapes = '<circle class="sun-core" cx="45" cy="43" r="18"/><path class="sun-rays" d="M45 13v-7m0 74v-7M15 43H8m74 0h-7M24 22l-5-5m52 52-5-5m0-42 5-5m-52 52 5-5"/>';
    if (icon === 'sun-cloud') shapes = sun + cloud;
    if (icon === 'rain') shapes = cloud + rain;
    if (icon === 'snow') shapes = cloud + snow;
    if (icon === 'storm') shapes = cloud + '<path class="lightning" d="m48 64-9 13h9l-3 11 14-17h-10l5-7"/>';
    if (icon === 'fog') shapes = cloud + '<path class="fog-line" d="M21 71h47m-40 8h34"/>';

    return `<svg class="weather-svg ${size}" viewBox="0 0 90 90" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${shapes}</svg>`;
}

function formatTemperature(value) {
    return Number.isFinite(value) ? `${Math.round(value)}°` : '—°';
}

function windDirectionFor(degrees) {
    if (!Number.isFinite(degrees)) return { short: '—', full: 'Направление неизвестно' };
    const index = Math.round((((degrees % 360) + 360) % 360) / 22.5) % windDirections.length;
    return windDirections[index];
}

function setAtmosphere(weather, windSpeed) {
    let condition = weather.icon;
    const showClouds = condition === 'cloud' || condition === 'sun-cloud';
    if (condition === 'sun-cloud') condition = 'sun';
    if (windSpeed >= 35 && !['rain', 'storm', 'fog', 'snow'].includes(condition)) condition = 'wind';
    elements.atmosphere.dataset.weather = condition;
    elements.atmosphere.dataset.cloudy = String(showClouds);
    elements.atmosphere.dataset.windy = windSpeed >= 35 ? 'true' : 'false';
    document.body.dataset.weather = condition;
}

function updateLocalClock() {
    try {
        elements.localClock.textContent = new Intl.DateTimeFormat('ru-RU', {
            timeZone: activeTimezone,
            hour: '2-digit',
            minute: '2-digit'
        }).format(new Date());
    } catch {
        elements.localClock.textContent = new Intl.DateTimeFormat('ru-RU', {
            hour: '2-digit',
            minute: '2-digit'
        }).format(new Date());
    }
}

function animateTemperature(target, shouldAnimate) {
    window.cancelAnimationFrame(temperatureAnimation);
    const previous = Number(elements.temperature.textContent);
    if (!shouldAnimate || window.matchMedia('(prefers-reduced-motion: reduce)').matches
        || !Number.isFinite(previous) || previous === target) {
        elements.temperature.textContent = target;
        return;
    }

    const startedAt = performance.now();
    const duration = 430;
    const update = (timestamp) => {
        const progress = Math.min((timestamp - startedAt) / duration, 1);
        const eased = 1 - (1 - progress) ** 4;
        elements.temperature.textContent = Math.round(previous + (target - previous) * eased);
        if (progress < 1) {
            temperatureAnimation = window.requestAnimationFrame(update);
        } else {
            elements.temperature.textContent = target;
        }
    };
    temperatureAnimation = window.requestAnimationFrame(update);
}

function animateHeroUpdate() {
    elements.hero.classList.remove('is-changing');
    void elements.hero.offsetWidth;
    elements.hero.classList.add('is-changing');
}

function getHoursForDay(data, date, isToday) {
    const dayHours = data.hourly.time
        .map((time, index) => time.slice(0, 10) === date ? index : -1)
        .filter((index) => index >= 0);
    const availableHours = isToday
        ? dayHours.filter((index) => data.hourly.time[index] >= data.current.time.slice(0, 13))
        : dayHours;
    const count = Math.min(8, availableHours.length);

    return Array.from({ length: count }, (_, index) => {
        const position = count === 1 ? 0 : Math.round(index * (availableHours.length - 1) / (count - 1));
        return availableHours[position];
    });
}

function renderSelectedDay(dayIndex, shouldAnimate = true) {
    const data = activeForecast;
    const daily = data.daily;
    const date = daily.time[dayIndex];
    const currentDate = data.current.time.slice(0, 10);
    const isToday = date === currentDate;
    const dayHours = data.hourly.time
        .map((time, index) => time.slice(0, 10) === date ? index : -1)
        .filter((index) => index >= 0);
    const currentWeather = weatherForCode(data.current.weather_code);
    const dailyWeather = weatherForCode(daily.weather_code[dayIndex]);
    const weather = isToday ? currentWeather : dailyWeather;
    const currentHourIndex = data.hourly.time.findIndex((time) => time.slice(0, 13) === data.current.time.slice(0, 13));
    const referenceHourIndex = isToday && currentHourIndex >= 0
        ? currentHourIndex
        : dayHours.length ? dayHours.reduce((closest, index) => {
            const hour = Number(data.hourly.time[index].slice(11, 13));
            return Math.abs(hour - 12) < Math.abs(Number(data.hourly.time[closest].slice(11, 13)) - 12) ? index : closest;
        }, dayHours[0]) : 0;
    const humidityValues = dayHours.map((index) => data.hourly.relative_humidity_2m[index]).filter(Number.isFinite);
    const averageHumidity = humidityValues.length
        ? humidityValues.reduce((total, value) => total + value, 0) / humidityValues.length
        : data.current.relative_humidity_2m;
    const windSpeed = isToday ? data.current.wind_speed_10m : daily.wind_speed_10m_max[dayIndex];
    const windDegrees = isToday ? data.current.wind_direction_10m : daily.wind_direction_10m_dominant[dayIndex];
    const direction = windDirectionFor(windDegrees);
    const hoursToShow = getHoursForDay(data, date, isToday);

    elements.summaryLabel.textContent = isToday ? 'СЕГОДНЯ' : formatDay(date, dayIndex).toLocaleUpperCase('ru-RU');
    elements.description.textContent = weather.title;
    animateTemperature(Math.round(isToday ? data.current.temperature_2m : daily.temperature_2m_max[dayIndex]), shouldAnimate);
    elements.feelsLike.textContent = Math.round(isToday
        ? data.current.apparent_temperature
        : data.hourly.apparent_temperature[referenceHourIndex]);
    elements.icon.innerHTML = weatherSvg(weather.icon, 'hero-weather');
    elements.todayHigh.textContent = formatTemperature(daily.temperature_2m_max[dayIndex]);
    elements.todayLow.textContent = formatTemperature(daily.temperature_2m_min[dayIndex]);
    elements.todaySummary.textContent = `${weather.title} · ${isToday ? 'сейчас' : 'прогноз'}`;
    elements.humidity.textContent = `${Math.round(isToday ? data.current.relative_humidity_2m : averageHumidity)}%`;
    elements.wind.textContent = `${Math.round(windSpeed)} км/ч`;
    elements.windDirection.textContent = direction.full;
    elements.windArrow.style.transform = `rotate(${Number.isFinite(windDegrees) ? windDegrees : 0}deg)`;
    elements.windArrow.setAttribute('aria-label', direction.full);
    elements.precipitation.textContent = `${Math.round(daily.precipitation_probability_max[dayIndex] || 0)}%`;
    elements.hourlyCaption.textContent = `${formatDay(date, dayIndex)} · ${activePlace.name}`;
    setAtmosphere(weather, daily.wind_speed_10m_max[dayIndex]);

    elements.hourly.innerHTML = hoursToShow.map((sourceIndex, index) => {
        const time = data.hourly.time[sourceIndex];
        const hourWeather = weatherForCode(data.hourly.weather_code[sourceIndex]);
        const label = isToday && index === 0 ? 'Сейчас' : time.slice(11, 16);
        const hourDirection = windDirectionFor(data.hourly.wind_direction_10m[sourceIndex]);
        return `<article class="hour-card${isToday && index === 0 ? ' is-current' : ''}" style="--hour-delay: ${index * 45}ms">
            <span class="hour-label">${label}</span>
            <span class="hour-icon">${weatherSvg(hourWeather.icon, 'hour-weather')}</span>
            <strong>${Math.round(data.hourly.temperature_2m[sourceIndex])}°</strong>
            <span class="hour-wind">${Math.round(data.hourly.wind_speed_10m[sourceIndex])} км/ч · ${hourDirection.short}</span>
            <span class="hour-rain">${Math.round(data.hourly.precipitation_probability[sourceIndex] || 0)}% осадков</span>
        </article>`;
    }).join('') || '<div class="forecast-placeholder">Почасовой прогноз недоступен для этой даты.</div>';

    elements.forecast.querySelectorAll('[data-day-index]').forEach((button) => {
        const isSelected = Number(button.dataset.dayIndex) === dayIndex;
        button.classList.toggle('is-selected', isSelected);
        button.setAttribute('aria-pressed', String(isSelected));
    });
    if (shouldAnimate) animateHeroUpdate();
}

function formatDay(dateString, index) {
    if (index === 0) return 'Сегодня';
    if (index === 1) return 'Завтра';
    const [year, month, day] = dateString.split('-').map(Number);
    return new Intl.DateTimeFormat('ru-RU', { weekday: 'short' })
        .format(new Date(year, month - 1, day))
        .replace('.', '');
}

function formatDateTime(dateTime) {
    const [date, time] = dateTime.split('T');
    if (!date || !time) return 'Местное время';
    const [year, month, day] = date.split('-').map(Number);
    const dateLabel = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })
        .format(new Date(year, month - 1, day));
    return `${dateLabel} · ${time.slice(0, 5)}`;
}

function showNotice(message, isError = false) {
    elements.notice.textContent = message;
    elements.notice.classList.toggle('is-error', isError);
    elements.notice.hidden = !message;
}

function setLoading(isLoading) {
    document.body.classList.toggle('is-loading', isLoading);
    elements.form.querySelector('button').disabled = isLoading;
    elements.locate.disabled = isLoading;
}

function displayForecast(data, place) {
    const today = data.daily;
    activeForecast = data;
    activePlace = place;
    activeTimezone = data.timezone || place.timezone || 'UTC';

    elements.city.textContent = place.name;
    elements.region.textContent = [place.admin1, place.country]
        .filter((part, index, list) => part && list.indexOf(part) === index && part !== place.name)
        .join(' · ') || place.country || `${place.latitude.toFixed(2)}, ${place.longitude.toFixed(2)}`;
    elements.updated.textContent = `Прогноз · ${formatDateTime(data.current.time)}`;
    updateLocalClock();

    elements.forecast.innerHTML = today.time.map((date, index) => {
        const weather = weatherForCode(today.weather_code[index]);
        return `<button class="forecast-card" type="button" data-day-index="${index}" aria-pressed="${index === 0}" style="--card-delay: ${index * 55}ms">
            <span class="forecast-day">${formatDay(date, index)}</span>
            <span class="forecast-date">${date.slice(8, 10)}.${date.slice(5, 7)}</span>
            <span class="forecast-weather">${weatherSvg(weather.icon, 'small-weather')}</span>
            <span class="forecast-condition">${weather.title}</span>
            <span class="forecast-range"><strong>${Math.round(today.temperature_2m_max[index])}°</strong><span>${Math.round(today.temperature_2m_min[index])}°</span></span>
        </button>`;
    }).join('');

    elements.forecast.querySelectorAll('[data-day-index]').forEach((button) => {
        button.addEventListener('click', () => renderSelectedDay(Number(button.dataset.dayIndex)));
    });
    renderSelectedDay(0, false);
    showNotice('');
}

async function loadWeather(place) {
    weatherController?.abort();
    weatherController = new AbortController();
    const { signal } = weatherController;
    setLoading(true);
    showNotice('Загружаем прогноз…');

    const parameters = new URLSearchParams({
        latitude: place.latitude,
        longitude: place.longitude,
        current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m',
        hourly: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_direction_10m_dominant',
        forecast_days: '7',
        timezone: 'auto'
    });

    try {
        const response = await fetch(`${FORECAST_URL}?${parameters}`, { signal });
        if (!response.ok) throw new Error('Не удалось получить прогноз погоды.');
        const data = await response.json();
        if (!data.current || !data.daily || !data.hourly) throw new Error('Сервис вернул неполные данные.');
        displayForecast(data, place);
    } catch (error) {
        if (error.name === 'AbortError') return;
        showNotice(error.message || 'Не удалось загрузить погоду. Попробуйте ещё раз.', true);
    } finally {
        if (!signal.aborted) setLoading(false);
    }
}

function describePlace(place) {
    return [place.name, place.admin1, place.country]
        .filter((part, index, list) => part && list.indexOf(part) === index)
        .join(', ');
}

function escapeHtml(value) {
    const characters = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value).replace(/[&<>"']/g, (character) => characters[character]);
}

function closeResults() {
    elements.results.hidden = true;
    elements.results.innerHTML = '';
    elements.input.setAttribute('aria-expanded', 'false');
}

function showResults(places) {
    if (!places.length) {
        elements.results.innerHTML = '<div class="search-empty">Ничего не нашли. Попробуйте другое название.</div>';
        elements.results.hidden = false;
        elements.input.setAttribute('aria-expanded', 'true');
        return;
    }

    elements.results.innerHTML = places.map((place, index) => `
        <button class="result-option" type="button" role="option" data-result="${index}">
            <span class="result-pin" aria-hidden="true">⌖</span>
            <span><strong>${escapeHtml(describePlace(place))}</strong><small>${escapeHtml(place.timezone || 'Местное время')}</small></span>
            <span class="result-arrow" aria-hidden="true">↗</span>
        </button>`).join('');
    elements.results.hidden = false;
    elements.input.setAttribute('aria-expanded', 'true');
    elements.results.querySelectorAll('[data-result]').forEach((button) => {
        button.addEventListener('click', () => selectPlace(places[Number(button.dataset.result)]));
    });
}

async function searchPlaces(query) {
    searchController?.abort();
    searchController = new AbortController();
    const parameters = new URLSearchParams({ name: query, count: '6', language: 'ru', format: 'json' });
    elements.results.innerHTML = '<div class="search-empty">Ищем места…</div>';
    elements.results.hidden = false;
    elements.input.setAttribute('aria-expanded', 'true');

    try {
        const response = await fetch(`${GEOCODING_URL}?${parameters}`, { signal: searchController.signal });
        if (!response.ok) throw new Error('Поиск временно недоступен.');
        const data = await response.json();
        showResults(data.results || []);
    } catch (error) {
        if (error.name !== 'AbortError') {
            elements.results.innerHTML = '<div class="search-empty">Не удалось выполнить поиск. Проверьте подключение.</div>';
            elements.results.hidden = false;
        }
    }
}

function selectPlace(place) {
    closeResults();
    elements.input.value = describePlace(place);
    loadWeather(place);
}

elements.input.addEventListener('input', () => {
    const query = elements.input.value.trim();
    window.clearTimeout(searchTimer);
    if (query.length < 2) {
        closeResults();
        return;
    }
    searchTimer = window.setTimeout(() => searchPlaces(query), 300);
});

elements.form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const query = elements.input.value.trim();
    if (query.length < 2) {
        elements.input.focus();
        return;
    }
    window.clearTimeout(searchTimer);
    await searchPlaces(query);
});

elements.input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeResults();
    if (event.key === 'Enter' && !elements.results.hidden) {
        const firstResult = elements.results.querySelector('[data-result]');
        if (firstResult) {
            event.preventDefault();
            firstResult.click();
        }
    }
});

document.addEventListener('click', (event) => {
    if (!event.target.closest('.search-area')) closeResults();
});

document.querySelectorAll('[data-city]').forEach((button) => {
    button.addEventListener('click', () => {
        elements.input.value = button.dataset.city;
        searchPlaces(button.dataset.city);
    });
});

elements.locate.addEventListener('click', () => {
    if (!navigator.geolocation) {
        showNotice('Геолокация не поддерживается этим браузером.', true);
        return;
    }
    showNotice('Определяем ваше местоположение…');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
        const place = {
            name: 'Моё местоположение',
            admin1: '',
            country: '',
            latitude: coords.latitude,
            longitude: coords.longitude
        };
        elements.input.value = '';
        loadWeather(place);
    }, () => {
        showNotice('Не удалось определить местоположение. Разрешите доступ или найдите город вручную.', true);
    }, { enableHighAccuracy: false, timeout: 10000 });
});

loadWeather({ name: 'Москва', admin1: 'Москва', country: 'Россия', latitude: 55.7522, longitude: 37.6156 });
updateLocalClock();
window.setInterval(updateLocalClock, 30_000);
