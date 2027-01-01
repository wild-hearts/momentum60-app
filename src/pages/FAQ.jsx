import {Link} from 'react-router-dom';
const answers=[
 ['What do I do each day?','Choose one practice, give it a familiar cue, and record it when you do it. Set a smaller version too: a paragraph instead of ten pages, for example. Either version counts.'],
 ['What if I miss a day?','Return to today. Earlier actions stay recorded. There is no forced restart and no catch-up requirement.'],
 ['Do I have to listen or write?','No. Music and reflection are optional. Your action counts without either.'],
 ['What does it cost and what is included?','A$4.99 once on the website. In the Apple and Google apps the store shows the price before you buy. It includes the 60-day programme, its album, a journal and repeat seasons. There is no subscription and your access does not expire.'],
 ['What happens after day 60?','Review your completed season, archive it and begin another with your existing practice. Repeat seasons use the same programme and album at no extra cost; new material is not promised.'],
 ['Can I pause?','You can pause the programme in Today. Your day count pauses. Nothing else is charged while you are away.'],
 ['Do I need to buy the books?','No. The practice, album and journal work without buying a book.'],
 ['Is a personal song included?','No. Personal-song rewards belong to the earlier challenge and are available only to eligible earlier participants under their original offer.'],
 ['Is there anything to cancel?','No. You pay once and nothing renews. For a refund, ask Apple or Google if you bought in their app, or email us if you bought on the website.'],
 ['Does it work offline?','Previously loaded history and recovered drafts may be available on this device. Recording actions, loading your practice and checking your access need a connection. Music streams online. Check that a reflection says Saved before relying on its online copy.'],
 ['Where is Team Up?','Partner sharing is unavailable in this release while its privacy controls are improved.'],
 ['How do I get help?','Email info@themomentumrule.com with what happened and your device type. Never send your password or private journal text.']
];
export default function FAQ(){return <main className="app-container"><h1>How Momentum 60 works</h1>{answers.map(([q,a])=><section key={q}><h2>{q}</h2><p>{a}</p></section>)}<p><Link to="/settings">Settings and purchases</Link> · <Link to="/delete-account">Account deletion</Link></p></main>}
