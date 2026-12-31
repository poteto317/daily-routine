import SwiftUI

struct PrivacyView: View {
    @Environment(DailyStore.self) private var store

    var body: some View {
        DailyPage("利用規約・プライバシー", systemImage: "hand.raised.fill") {
            DailySection("利用にあたって", systemImage: "person.fill.checkmark") {
                Text("ご自身の記録の管理にお使いください。ほかの人の情報や写真は、本人の許可を得たものだけを扱ってください。")
                Text("大切な記録は定期的にバックアップしてください。書き出す JSON は暗号化されません。ファイルを開ける人は記録を読めます。")
            }
            DailySection("記録の保存先", systemImage: "internaldrive") {
                if store.isLocalOnly {
                    Text("端末版はこのアプリ内に記録を保存します。標準版とは別の保存先で、クラウドには同期しません。")
                } else {
                    Text("記録はこの端末にアカウント別に保存され、同期した記録は Google の Firebase にも保存されます。ログインには Firebase、アプリの確認には App Attest を使います。管理者はメールアドレスなどの登録情報を確認できます。")
                    Text("API キーを渡した相手は、許可した範囲でクラウド上の記録を利用できます。キーは安全に保管してください。")
                }
                Text("通常の通知はこの端末で予約します。")
                if !store.isLocalOnly {
                    Text("サーバー配信が利用できる構成で配信を選ぶと、予定の識別子、曜日、開始時刻、通知までの分数と端末の通知用トークンを Firebase に送ります。")
                }
                Text("アプリを削除すると端末内の記録が失われます。削除や機種変更の前に、設定の「バックアップ」でファイルに保存してください。")
            }
            DailySection("外部サービスに送る情報", systemImage: "network") {
                Text("地域の検索語と予報の地点は Open-Meteo に送ります。現在地の座標は小数第 2 位までに丸めます。地名の確認が必要なときは Apple にも送ります。")
                Text("「更新を確認」を押すと、アプリの公開情報を配布サイトから取得します。記録は送信しません。")
                if !store.isLocalOnly {
                    Text("写真の判定を選ぶと、画像と支出カテゴリ名または種目名・ID を Firebase 経由で Anthropic の Claude に送ります。画像はアプリ内の記録には保存しません。送信先に残る場合があります。")
                    Text("報告や問い合わせは Firebase に保存され、開発者のスクラムかんばんに掲載されます。整理のため Claude に送る場合があります。個人情報は書かないでください。")
                }
            }
        }
    }
}
