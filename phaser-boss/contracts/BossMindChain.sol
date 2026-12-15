// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// Boss Mind บน KUB Chain (AI Arcade)
///  1) บันทึกผลทุกแมตช์ (digest) + สถานะบอส (LV, แมตช์, ผู้ชนะ/แพ้, ท่าที่บอสเรียนรู้) ให้ตรวจสอบได้
///  2) ชนะบอส = ได้ "การ์ดท่า" 1 ใน 8 ใบ สุ่มจาก blockhash ของบล็อกถัดจากบล็อกที่บันทึกแมตช์ (commit-reveal ใครก็เรียก revealCard ได้)
///  3) ผู้เล่นเชื่อมกระเป๋าแล้ว mintCard(digest) เก็บการ์ดเป็น NFT (ERC-721 / KAP721-compatible) โอนต่อได้ = ส่งออกเป็น NFT
/// ผู้เล่นเป็น Guest ได้เต็มรูปแบบ: relayer ของเกมบันทึกแมตช์ ผู้เล่นจ่าย gas เฉพาะตอนมินต์การ์ด
/// คอมไพล์ด้วย evmVersion istanbul (KUB Mainnet ไม่รองรับ PUSH0)
contract BossMindChain {
    string public constant name = "Boss Mind Move Card";
    string public constant symbol = "BMCARD";
    uint8 public constant CARDS = 8;
    address public owner;

    struct BossState {
        uint32 level; uint32 matches; uint32 playerWins; uint32 bossWins; uint64 learnedMoves; uint64 updatedAt;
    }
    struct CardInfo { uint8 card; uint32 bossLevel; uint32 score; uint64 mintedAt; bytes32 digest; }

    BossState public boss;
    uint256 public totalSupply;
    mapping(bytes32 => bool) public digestUsed;
    mapping(bytes32 => bool) public matchWon;
    mapping(bytes32 => uint64) public matchBlock;     // บล็อกที่บันทึกแมตช์
    mapping(bytes32 => uint8) public cardOf;          // การ์ดที่สุ่มได้ + 1 (0 = ยังไม่สุ่ม)
    mapping(bytes32 => uint32) private _score;
    mapping(bytes32 => uint32) private _level;
    mapping(bytes32 => bool) public cardMinted;
    mapping(uint256 => CardInfo) public cards;
    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) public getApproved;
    mapping(address => mapping(address => bool)) public isApprovedForAll;

    event MatchRecorded(uint256 indexed id, bytes32 indexed digest, string player, bool won, uint32 score, uint32 bossLevel, uint32 matches, uint64 learnedMoves);
    event CardRevealed(bytes32 indexed digest, uint8 card, bytes32 seedBlockHash);
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);
    event OwnerChanged(address indexed newOwner);

    modifier onlyOwner() { require(msg.sender == owner, "not owner"); _; }

    constructor() { owner = msg.sender; }

    function setOwner(address next) external onlyOwner { require(next != address(0), "zero"); owner = next; emit OwnerChanged(next); }

    function recordMatch(bytes32 digest, string calldata player, bool won, uint32 score, uint32 level, uint64 learnedMoves) external onlyOwner {
        require(!digestUsed[digest], "duplicate");
        digestUsed[digest] = true; matchWon[digest] = won; matchBlock[digest] = uint64(block.number);
        _score[digest] = score; _level[digest] = level;
        boss.matches += 1;
        if (won) boss.playerWins += 1; else boss.bossWins += 1;
        boss.level = level; boss.learnedMoves = learnedMoves; boss.updatedAt = uint64(block.timestamp);
        emit MatchRecorded(boss.matches, digest, player, won, score, level, boss.matches, learnedMoves);
    }

    /// สุ่มการ์ดจาก blockhash ของบล็อก (บล็อกที่บันทึกแมตช์ + 1) ซึ่งยังไม่มีอยู่ตอนบันทึก — ใครเรียกก็ได้ ภายใน 256 บล็อก (~13 นาที)
    function revealCard(bytes32 digest) external returns (uint8 card) {
        require(matchWon[digest], "no win");
        require(cardOf[digest] == 0, "revealed");
        uint256 b = uint256(matchBlock[digest]) + 1;
        require(block.number > b, "too early");
        require(block.number <= b + 255, "expired");
        bytes32 h = blockhash(b);
        card = uint8(uint256(keccak256(abi.encodePacked(h, digest))) % CARDS);
        cardOf[digest] = card + 1;
        emit CardRevealed(digest, card, h);
    }

    /// ผู้เล่นเก็บการ์ดที่ชนะ (ต้องรู้ digest ของแมตช์ตัวเอง) — มินต์ให้ผู้เรียก จ่าย gas เอง
    function mintCard(bytes32 digest) external returns (uint256 id) {
        require(cardOf[digest] != 0, "not revealed");
        require(!cardMinted[digest], "minted");
        cardMinted[digest] = true;
        id = ++totalSupply;
        _owners[id] = msg.sender; _balances[msg.sender] += 1;
        cards[id] = CardInfo(cardOf[digest] - 1, _level[digest], _score[digest], uint64(block.timestamp), digest);
        emit Transfer(address(0), msg.sender, id);
    }

    // ----- ERC-721 -----
    function ownerOf(uint256 id) public view returns (address o) { o = _owners[id]; require(o != address(0), "no token"); }
    function balanceOf(address a) external view returns (uint256) { require(a != address(0), "zero"); return _balances[a]; }
    function approve(address to, uint256 id) external {
        address o = ownerOf(id); require(msg.sender == o || isApprovedForAll[o][msg.sender], "not allowed");
        getApproved[id] = to; emit Approval(o, to, id);
    }
    function setApprovalForAll(address op, bool ok) external { isApprovedForAll[msg.sender][op] = ok; emit ApprovalForAll(msg.sender, op, ok); }
    function transferFrom(address from, address to, uint256 id) public {
        address o = ownerOf(id); require(o == from && to != address(0), "bad transfer");
        require(msg.sender == o || getApproved[id] == msg.sender || isApprovedForAll[o][msg.sender], "not allowed");
        delete getApproved[id]; _balances[from] -= 1; _balances[to] += 1; _owners[id] = to;
        emit Transfer(from, to, id);
    }
    function safeTransferFrom(address from, address to, uint256 id) external { transferFrom(from, to, id); }
    function safeTransferFrom(address from, address to, uint256 id, bytes calldata) external { transferFrom(from, to, id); }
    function supportsInterface(bytes4 i) external pure returns (bool) { return i == 0x01ffc9a7 || i == 0x80ac58cd || i == 0x5b5e139f; }

    function cardName(uint8 c) public pure returns (string memory) {
        if (c == 0) return "Iron Fist"; if (c == 1) return "Razor Kick"; if (c == 2) return "Bulwark";
        if (c == 3) return "Grappler"; if (c == 4) return "Vampire"; if (c == 5) return "Second Wind";
        if (c == 6) return "Mind Veil"; return "Tie Breaker";
    }
    function tokenURI(uint256 id) external view returns (string memory) {
        ownerOf(id);
        CardInfo memory b = cards[id];
        bytes memory json = abi.encodePacked(
            '{"name":"', cardName(b.card), ' #', _str(id), '","description":"Move card won by defeating the AI boss MIND in Boss Mind. Equip it to change how you fight.",',
            '"attributes":[{"trait_type":"Card","value":"', cardName(b.card), '"},{"trait_type":"Boss Level","value":', _str(b.bossLevel), '},{"trait_type":"Score","value":', _str(b.score), '}]}'
        );
        return string(abi.encodePacked("data:application/json;base64,", _b64(json)));
    }

    function _str(uint256 v) private pure returns (string memory) {
        if (v == 0) return "0";
        uint256 t = v; uint256 n;
        while (t != 0) { n++; t /= 10; }
        bytes memory s = new bytes(n);
        while (v != 0) { n--; s[n] = bytes1(uint8(48 + v % 10)); v /= 10; }
        return string(s);
    }
    function _b64(bytes memory d) private pure returns (string memory) {
        bytes memory T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        uint256 len = d.length; if (len == 0) return "";
        bytes memory o = new bytes(4 * ((len + 2) / 3));
        uint256 j;
        for (uint256 i = 0; i < len; i += 3) {
            uint256 a = uint8(d[i]); uint256 b = i + 1 < len ? uint8(d[i + 1]) : 0; uint256 c = i + 2 < len ? uint8(d[i + 2]) : 0;
            uint256 x = (a << 16) | (b << 8) | c;
            o[j++] = T[(x >> 18) & 63]; o[j++] = T[(x >> 12) & 63];
            o[j++] = i + 1 < len ? T[(x >> 6) & 63] : bytes1("=");
            o[j++] = i + 2 < len ? T[x & 63] : bytes1("=");
        }
        return string(o);
    }
}
