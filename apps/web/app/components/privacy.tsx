import { useRef } from "react";
import { ShieldCheck, X } from "lucide-react";
export function Privacy({ english }: { english: boolean }) {
  const modal = useRef<HTMLDialogElement>(null);
  const title = english ? "Privacy" : "Приватність";
  const paragraphs = english
    ? [
        "Your nickname, avatar and card count are visible to everyone in the room. Use a nickname that does not identify you. Anyone with an invitation can join an open lobby.",
        "The server holds seats, session keys and cards in memory to run the game. Rooms close automatically after 5 minutes without connected players or authenticated requests. Bots do not keep rooms open. A server restart clears all games. We do not keep accounts or match histories.",
        "This browser stores your language, theme and room keys so you can reconnect. Clearing site data removes them and may cost you your seat. Do not share your session key.",
        "Hosting and tunnel providers may process IP addresses and request logs to deliver and protect the service.",
      ]
    : [
        "Учасники кімнати бачать твій нік, аватар і кількість карт. Обирай нік без особистих даних. До відкритої кімнати може приєднатися кожен, хто має запрошення.",
        "Для гри сервер тримає в пам’яті місця гравців, ключі сесій і карти. Кімната автоматично закривається, якщо протягом 5 хвилин немає підключених гравців і запитів від учасників. Боти не продовжують цей час. Перезапуск сервера очищає всі партії. Ми не ведемо облікових записів та історії ігор.",
        "Браузер зберігає мову, тему й ключі кімнат для повторного входу. Якщо очистити дані сайту, ти можеш втратити своє місце. Не передавай нікому ключ сесії.",
        "Провайдери хостингу й тунелю можуть обробляти IP-адреси та журнали запитів для роботи й захисту сервісу.",
      ];
  return (
    <footer className="site-footer">
      <span>
        © {new Date().getFullYear()} Wild Deck.{" "}
        {english ? "All rights reserved." : "Усі права захищено."}
      </span>
      <button onClick={() => modal.current?.showModal()}>
        <ShieldCheck size={16} />
        {title}
      </button>
      <dialog ref={modal} className="guide" aria-labelledby="privacy-title">
        <div className="guide-head">
          <h2 id="privacy-title">{title}</h2>
          <button
            aria-label={english ? "Close" : "Закрити"}
            onClick={() => modal.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <div className="guide-scroll" tabIndex={0}>
          {paragraphs.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      </dialog>
    </footer>
  );
}
