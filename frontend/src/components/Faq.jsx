import { FAQ, isiJawaban } from '../data/faq.js';
import { useChat } from '../store/chat.jsx';
import { useMenus } from '../store/menus.jsx';

export default function Faq() {
  const chat = useChat();
  const { menus } = useMenus();
  const minimum = menus.length ? Math.min(...menus.map((menu) => menu.minimumOrder)) : 20;

  return (
    <section className="section faq" id="faq" aria-labelledby="faq-title">
      <div className="faq-layout">
        <div className="faq-head">
          <p className="eyebrow">PERTANYAAN UMUM</p>
          <h2 className="section-title" id="faq-title">
            Yang sering <em>ditanyakan.</em>
          </h2>
          <p className="section-aside">Belum ketemu jawabannya? Tanya Dee Bot atau hubungi pemilik lewat WhatsApp.</p>
        </div>
        <div className="faq-groups">
          {FAQ.map((grup) => (
            <div key={grup.judul} className="faq-group">
              <h3 className="faq-group-title">{grup.judul}</h3>
              <div className="faq-list">
                {grup.items.map((item) => (
                  <details key={item.q} className="faq-item">
                    <summary>
                      <span>{item.q}</span>
                      <span className="faq-sign" aria-hidden="true" />
                    </summary>
                    <p>
                      {isiJawaban(item.a, { minimum })}
                      {item.aksi === 'deebot' ? (
                        <>
                          {' '}
                          <button type="button" className="link-orange" onClick={() => chat.openChat()} aria-haspopup="dialog">
                            Tanya Dee Bot
                          </button>
                        </>
                      ) : null}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
