// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Starter
/// @notice A tiny example contract. Use it to practise the deploy steps,
///         then replace it with the contract for your own track.
/// @dev It shows three things the judges look for: stored data, an event,
///      and access control (only the owner can change the message).
contract Starter {
    // The address that deployed the contract. Nobody else can change the message.
    address public owner;

    // The message stored on the blockchain.
    string public message;

    // How many times the message has been changed.
    uint256 public updateCount;

    // An event is a public record that anyone can read on the explorer.
    event MessageUpdated(address indexed updatedBy, string newMessage);

    constructor(string memory firstMessage) {
        owner = msg.sender;
        message = firstMessage;
    }

    // Access control: this check runs before the function body.
    modifier onlyOwner() {
        require(msg.sender == owner, "Only the owner can do this");
        _;
    }

    function setMessage(string calldata newMessage) external onlyOwner {
        message = newMessage;
        updateCount += 1;
        emit MessageUpdated(msg.sender, newMessage);
    }
}
