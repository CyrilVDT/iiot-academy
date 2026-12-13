/* =====================================================================
   IIoT Академия — модули и уроки (владелец: Агент 3)
   window.MODULES — 6 модулей; window.LESSONS — уроки (html — готовый HTML).
   Источник фактов: research/knowledge-base.md (пункты [проверить] не используются как точные факты).
   ===================================================================== */
window.MODULES = [
  { id: "basics", title: "Основы IIoT и архитектура", icon: "🏭",
    description: "Что такое промышленный интернет вещей, чем OT отличается от IT, путь данных от датчика до экрана, edge и облако." },
  { id: "plc", title: "PLC и автоматизация", icon: "🎛️",
    description: "Как работает контроллер Siemens S7: цикл, входы/выходы, адреса и блоки, TIA Portal, HMI/SCADA и частотники." },
  { id: "networks", title: "Промышленные сети", icon: "🌐",
    description: "IP-адреса и подсети, VLAN и сегментация, SCALANCE и Teltonika, VPN и удалённый доступ, поиск неисправностей." },
  { id: "protocols", title: "Промышленные протоколы", icon: "📡",
    description: "MQTT, OPC UA, Modbus, S7, PROFINET, REST и WebSocket: как устроены и где применяются." },
  { id: "nodered", title: "Node-RED, FlowFuse и Revolution Pi", icon: "🔀",
    description: "Flows, сообщения msg и ноды, function и context, IIoT-палитра, Dashboard 2.0, FlowFuse Device Agent и edge на Revolution Pi." },
  { id: "data", title: "Данные, облако и аналитика", icon: "📈",
    description: "Временные ряды и InfluxDB, SQL, Siemens Insights Hub, предиктивное обслуживание, дашборды и алармы." }
];

window.LESSONS = [];
// Уроки лежат в content/lessons/<module>.js (каждый делает window.LESSONS.push)
